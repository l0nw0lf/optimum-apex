/**
 * Autonomous race simulation (deterministic, pure TypeScript, shared by the app, the tests and the server).
 *
 * MODEL
 * - A track is a loop of segments (straight / slow corner / fast corner / braking zone / rough / climb).
 * - Each car has six stats. In each segment the car has a TARGET SPEED computed from the stats that matter there.
 *   Actual speed chases the target with finite acceleration (Accel) and deceleration (Braking).
 * - ENERGY: boosting costs energy, has a cooldown, and only pays off on straights/climbs/fast sections, so WHEN you
 *   boost matters. Trailing cars regain energy slightly faster and get a slipstream (drafting) bonus; nothing
 *   punishes the leader.
 * - SIGNAL: periodic reaction windows. A fast tap earns a short, bounded edge. Not tapping = the average bot reaction.
 * - ENCOUNTERS: see encounter.ts. Attacker approach x defender reply, cooldowns, caps, bounded effects.
 * - TYRES & REPAIRS: tyres wear and small mistakes add damage; both slow the car mildly. A pit stop costs a fixed
 *   chunk of time and restores both. Every car follows the same baseline policy, so a player who never taps anything
 *   races on equal terms; manual play is a bounded bonus on top.
 * - Everything draws from one seeded RNG, and every human action is logged by step number, so
 *   (entrants + seed + action log) -> identical results. The server re-runs the log to verify results.
 * - A hard time cap guarantees the race always finishes.
 */
import { makeRng, type Rng } from './rng'
import type { Stats, BodyFamily } from '../data/cars'
import type { Track, SegType } from '../data/tracks'
import { resolveEncounter, pickAutoApproach, pickAutoDefense, contextApproach, contextHint, APPROACH_INFO, DEFENSE_INFO, APPROACHES, DEFENSES, COUNTER_COST, type Approach, type Defense } from './encounter'

export interface Entrant {
  id: string; name: string; team?: number; carName: string; family: BodyFamily; stats: Stats; rating: number
  paint: string; skill: number; isPlayer?: boolean
}
export type PromptKind = 'boost' | 'overtake' | 'defend' | 'conserve' | 'pit'
export interface Prompt {
  kind: PromptKind; title: string; detail: string; expiresAt: number; options: { id: string; label: string; effect: string; disabled?: boolean }[]
  /** id applied on timeout. 'hold' means "do nothing, baseline policy continues". */
  auto: string; opponent?: string
}
export interface RaceEvent { t: number; text: string; kind: 'info' | 'pass' | 'lap' | 'fast' | 'finish' | 'mistake' | 'choice' | 'encounter' | 'signal' | 'pit' | 'boost' }
export interface Telemetry {
  laps: number[]; sectorBest: number[]; sectorTimes: number[][]; topSpeed: number; accelSamples: number[]
  boosts: number; encWon: number; encLost: number; encDefended: number; passes: number; pits: number; draftSeconds: number
  signalBest: number; signalTaps: number; signalPerfect: number; manualBoosts: number; actions: number; speedSum: number; speedN: number
}
export interface CarState {
  e: Entrant; dist: number; speed: number; lap: number; energy: number
  boostUntil: number; boostMul: number; boostReadyAt: number; slowUntil: number
  edgeUntil: number; edgeMul: number; lineLossUntil: number; blockUntil: number
  chalReadyAt: number; immuneUntil: number; chalCount: number
  tyre: number; damage: number; pitRequest: boolean; pitDeclined: boolean; pitUntil: number
  finished: boolean; finishT: number; bestLap: number; lapStartT: number
  rank: number; prevRank: number; gapAhead: number; trend: number; grid: number
  promptCount: number; lastPromptAt: number
  sectorIdx: number; sectorStartT: number; accT0: number
  tel: Telemetry
  /** Per-race form: seeded, identical distribution for every car. Keeps results from being a pure stat sort. */
  form: number
}
export interface RaceOptions { seed: number; track: Track; laps?: number; catchUp?: boolean; maxPrompts?: number; /** entrant ids in qualifying order; computed if omitted */ grid?: string[] }

export type Action =
  | { k: 'choose'; id: string }
  | { k: 'boost' }
  | { k: 'challenge'; approach: Approach }
  | { k: 'react' }
  | { k: 'pit' }
export interface LoggedAction { n: number; car: string; a: Action }
export interface SignalState { id: number; opensAt: number; closesAt: number; rt: Record<string, number>; tier: Record<string, SignalTier> }
export type SignalTier = 'perfect' | 'good' | 'slow'

export const DT = 0.25
export const MAX_TIME = 1500
export const RULES = {
  boost: { cost: 25, cooldown: 12, manualMul: 1.06, autoMul: 1.04, dur: 5, minEnergy: 25 },
  challenge: { cooldown: 25, immunity: 20, maxPerRace: 6, range: 0.8, manualRange: 1.0 },
  edge: { win: 1.04, winDur: 4, lose: 0.95, loseDur: 2.5, block: 0.97, blockDur: 3, defendWin: 1.015, defendWinDur: 3 },
  signal: { every: 34, jitter: 18, window: 1.5, perfect: 0.45, good: 0.85, perfectMul: 1.035, perfectDur: 4, goodMul: 1.02, goodDur: 3, auto: 0.8 },
  tyre: { wearLaps: 3.3, penalty: 0.08, autoPitBelow: 25, autoRepairAbove: 30 },
  pit: { speed: 14, time: 8 },
  draft: { gap: 0.6, mul: 1.012 },
}
/** Boost only pays off where speed is not limited by the corner. This is why timing matters. */
const BOOST_FIT: Record<SegType, number> = { straight: 1, fast: 0.8, climb: 0.8, rough: 0.35, slow: 0.35, brake: 0.35 }
const WEAR_SEG: Record<SegType, number> = { straight: 0.8, fast: 1.0, climb: 1.1, rough: 1.4, slow: 1.2, brake: 1.3 }
const ACCEL_FROM = 45, ACCEL_TO = 55

/** Target speed per segment = base + sum(weight * stat). Weights are calibrated (see src/tests/calibrate.ts)
 *  so every starter's clean lap time lands within ~0.5% on every track; track fit is a mild hint, not a lock. */
export const WEIGHTS: Record<SegType, { base: number; w: Partial<Stats> }> = {
  straight: { base: 58.163, w: { topSpeed: 0.617, accel: 0.034 } },
  slow: { base: 32.484, w: { handling: 0.21, grip: 0.144 } },
  fast: { base: 54.273, w: { handling: 0.209, grip: 0.196 } },
  brake: { base: 36.806, w: { braking: 0.831 } },
  rough: { base: 40.75, w: { grip: 0.453, handling: 0.103 } },
  climb: { base: 38.504, w: { accel: 0.384, topSpeed: 0.17 } },
}
export const PHYS = { accBase: 2.8, accPer: 0.124, decBase: 9.063, decPer: 0.222 }
export const targetSpeed = (t: SegType, s: Stats) => {
  const W = WEIGHTS[t]; let v = W.base
  for (const k in W.w) v += (W.w as Record<string, number>)[k] * (s as unknown as Record<string, number>)[k]
  return v
}
const emptyTel = (): Telemetry => ({ laps: [], sectorBest: [Infinity, Infinity, Infinity], sectorTimes: [], topSpeed: 0, accelSamples: [], boosts: 0, encWon: 0, encLost: 0, encDefended: 0, passes: 0, pits: 0, draftSeconds: 0, signalBest: Infinity, signalTaps: 0, signalPerfect: 0, manualBoosts: 0, actions: 0, speedSum: 0, speedN: 0 })

/** Clean flying-lap time from stats alone: the same physics as the race (target speed chased with finite accel/brake),
 *  with no traffic, tyres or luck. Used for qualifying order, so grid slots reflect real pace rather than a rough estimate. */
export function cleanLapEstimate(track: Track, s: Stats, skill = 0) {
  const m = 1 + skill, acc = PHYS.accBase + PHYS.accPer * s.accel, dec = PHYS.decBase + PHYS.decPer * s.braking
  const cum: number[] = []; let L = 0; for (const sg of track.segments) { L += sg.len; cum.push(L) }
  const at = (d: number) => { for (let i = 0; i < cum.length; i++) if (d < cum[i]) return track.segments[i].t; return track.segments[track.segments.length - 1].t }
  let speed = targetSpeed(track.segments[track.segments.length - 1].t, s) * m, d = 0, t = 0
  while (d < L) { const tg = targetSpeed(at(d), s) * m; speed = Math.max(8, speed + Math.max(-dec * DT, Math.min(acc * DT, tg - speed))); d += speed * DT; t += DT }
  return t - (d - L) / speed
}

interface Pending { att: string; def: string; approach: Approach; seg: SegType }

export class Race {
  readonly opts: RaceOptions
  readonly track: Track
  readonly laps: number
  readonly lapLen: number
  readonly cars: CarState[]
  readonly events: RaceEvent[] = []
  readonly inputs: LoggedAction[] = []
  readonly gridOrder: CarState[]
  readonly qualiTimes: Record<string, number> = {}
  rng: Rng
  time = 0
  stepNo = 0
  phase: 'countdown' | 'racing' | 'finished' = 'countdown'
  countdown = 6
  prompts: Record<string, Prompt> = {}
  private pending: Record<string, Pending> = {}
  signal: SignalState | null = null
  lastSignal: Record<string, { rt: number; tier: SignalTier }> = {}
  private nextSignalAt = 0
  private signalId = 0
  finishOrder: CarState[] = []
  fastestLap = { name: '', t: Infinity }
  private cum: number[] = []
  private wearNorm = 1
  readonly localId: string | null

  constructor(entrants: Entrant[], opts: RaceOptions) {
    this.opts = opts; this.track = opts.track; this.laps = opts.laps ?? opts.track.laps
    this.rng = makeRng(opts.seed)
    let c = 0
    for (const s of opts.track.segments) { c += s.len; this.cum.push(c) }
    this.lapLen = c
    this.wearNorm = c / opts.track.segments.reduce((a, sg) => a + sg.len * WEAR_SEG[sg.t], 0)
    const avg = entrants.reduce((a, e) => a + e.rating, 0) / entrants.length
    const forms = entrants.map(() => (this.rng.next() + this.rng.next() + this.rng.next() - 1.5) * 0.03)
    // Qualifying: estimated clean lap + a little seeded noise. Slightly faster cars start nearer the front.
    const ents = entrants.map(e => (opts.catchUp ? { ...e, skill: e.skill - (e.rating - avg) * 0.0004 } : e))
    const q = ents.map((e, i) => ({ i, t: cleanLapEstimate(opts.track, e.stats, e.skill + forms[i]) * (1 + (this.rng.next() - 0.5) * 0.10) }))
    let order = q.sort((a, b) => a.t - b.t).map(x => x.i)
    if (opts.grid) {
      const idx = new Map(ents.map((e, i) => [e.id, i])); const forced = opts.grid.filter(id => idx.has(id)).map(id => idx.get(id)!)
      order = [...forced, ...order.filter(i => !forced.includes(i))]
    }
    const slotOf: number[] = []; order.forEach((ei, pos) => { slotOf[ei] = pos })
    this.cars = ents.map((e, i) => {
      const pos = slotOf[i]; const row = Math.floor(pos / 2), col = pos % 2
      this.qualiTimes[e.id] = q.find(x => x.i === i)!.t
      return {
        e, dist: -(row * 14 + col * 7), speed: 0, lap: 1, energy: 100, boostUntil: 0, boostMul: 1, boostReadyAt: 0, slowUntil: 0,
        edgeUntil: 0, edgeMul: 1, lineLossUntil: 0, blockUntil: 0, chalReadyAt: 0, immuneUntil: 0, chalCount: 0,
        tyre: 100, damage: 0, pitRequest: false, pitDeclined: false, pitUntil: 0,
        finished: false, finishT: 0, bestLap: Infinity, lapStartT: 0, rank: pos + 1, prevRank: pos + 1, gapAhead: 0, trend: 0, grid: pos + 1,
        promptCount: 0, lastPromptAt: -99, sectorIdx: 0, sectorStartT: 0, accT0: -1, tel: emptyTel(), form: forms[i],
      }
    })
    this.gridOrder = order.map(i => this.cars[i])
    this.localId = this.cars.find(x => x.e.isPlayer)?.e.id ?? null
    this.nextSignalAt = 14 + this.rng.next() * 10
    this.events.push({ t: 0, text: `${this.track.name}: ${this.laps} laps. Lights out soon.`, kind: 'info' })
  }

  /** The prompt shown to the local (first human) player. */
  get prompt(): Prompt | null { return this.localId ? this.prompts[this.localId] ?? null : null }
  /** Number of start lights lit (0..5). */
  get lights() { return this.phase === 'countdown' ? Math.max(0, Math.min(5, Math.floor(6 - this.countdown))) : 0 }
  car(id: string) { return this.cars.find(c => c.e.id === id) }
  /** Test helper: remove per-race form so clean lap times can be compared. */
  form0() { for (const c of this.cars) c.form = 0 }

  segAt(dist: number): SegType {
    const d = ((dist % this.lapLen) + this.lapLen) % this.lapLen
    for (let i = 0; i < this.cum.length; i++) if (d < this.cum[i]) return this.track.segments[i].t
    return this.track.segments[this.track.segments.length - 1].t
  }
  nextSegIn(dist: number, ahead: number): SegType { return this.segAt(dist + ahead) }

  private log(text: string, kind: RaceEvent['kind']) { this.events.push({ t: this.time, text, kind }); if (this.events.length > 300) this.events.shift() }
  private gap(back: CarState, front: CarState) { return Math.max(0, (front.dist - back.dist) / Math.max(20, back.speed)) }
  aheadOf(c: CarState) { return this.cars.find(o => o.rank === c.rank - 1 && !o.finished) }
  private isHuman(c: CarState) { return !!c.e.isPlayer }

  // ---------------------------------------------------------------- actions

  /** The one entry point for human input. Logged by step number so a server can replay it exactly. */
  act(a: Action, carId?: string): boolean {
    const id = carId ?? this.localId; if (!id) return false
    const c = this.car(id); if (!c || c.finished || this.phase === 'finished') return false
    this.inputs.push({ n: this.stepNo, car: id, a })
    const ok = this.apply(c, a); if (ok && a.k !== 'choose') c.tel.actions++; else if (ok && a.k === 'choose' && a.id !== 'auto' && a.id !== 'hold') c.tel.actions++
    return ok
  }
  /** Back-compat helper used by the prompt UI. */
  choose(choiceId: string, carId?: string) { return this.act({ k: 'choose', id: choiceId }, carId) }

  private apply(c: CarState, a: Action): boolean {
    if (this.phase !== 'racing') return false
    switch (a.k) {
      case 'choose': return this.resolvePrompt(c, a.id)
      case 'boost': if (!this.canBoost(c)) return false; this.doBoost(c, RULES.boost.manualMul, true); return true
      case 'react': return this.doReact(c)
      case 'pit': if (c.pitRequest || c.lap >= this.laps) return false; c.pitRequest = true; c.pitDeclined = false; this.log(`${c.e.name} will pit at the line`, 'pit'); return true
      case 'challenge': {
        if (!APPROACHES.includes(a.approach)) return false
        const tgt = this.aheadOf(c); if (!tgt || !this.canChallenge(c, tgt, RULES.challenge.manualRange)) return false
        delete this.prompts[c.e.id] // a manual challenge replaces any open overtake prompt
        this.beginEncounter(c, tgt, a.approach); return true
      }
    }
  }

  canBoost(c: CarState) { return this.phase === 'racing' && this.time >= c.boostReadyAt && c.energy >= RULES.boost.minEnergy && this.time >= c.pitUntil && this.time >= c.boostUntil }
  private doBoost(c: CarState, mul: number, manual: boolean) {
    c.boostMul = mul; c.boostUntil = this.time + RULES.boost.dur; c.boostReadyAt = this.time + RULES.boost.cooldown
    c.energy = Math.max(0, c.energy - (manual ? RULES.boost.cost : RULES.boost.cost - 5)); c.tel.boosts++; if (manual) c.tel.manualBoosts++
    if (manual) this.log(`${c.e.name} hits BOOST`, 'boost')
  }
  canChallenge(c: CarState, tgt: CarState, range: number) {
    return this.phase === 'racing' && this.time > 8 && !c.finished && !tgt.finished && this.time >= c.chalReadyAt && this.time >= tgt.immuneUntil
      && c.chalCount < RULES.challenge.maxPerRace && this.time >= c.pitUntil && this.time >= tgt.pitUntil && c.gapAhead < range
  }

  private resolvePrompt(c: CarState, choiceId: string): boolean {
    const p = this.prompts[c.e.id]; if (!p) return false
    const id = choiceId === 'auto' ? p.auto : choiceId
    const pend = this.pending[c.e.id]
    delete this.prompts[c.e.id]
    if (p.kind === 'overtake') {
      if (APPROACHES.includes(id as Approach)) {
        const tgt = this.aheadOf(c)
        if (tgt && this.canChallenge(c, tgt, RULES.challenge.manualRange + 0.4)) this.beginEncounter(c, tgt, id as Approach)
      } else if (id === 'auto') { /* handled below */ }
      else { c.chalReadyAt = Math.max(c.chalReadyAt, this.time + 8) } // "stay put": short rest so it does not re-prompt instantly
      return true
    }
    if (p.kind === 'defend' && pend) {
      delete this.pending[c.e.id]
      const att = this.car(pend.att)!
      const d: Defense = DEFENSES.includes(id as Defense) ? (id as Defense) : pickAutoDefense(this.rng, c.energy)
      this.settle(att, c, pend.approach, d, pend.seg, true)
      return true
    }
    if (p.kind === 'boost') { if (id === 'boost' && this.canBoost(c)) this.doBoost(c, RULES.boost.manualMul, true); return true }
    if (p.kind === 'conserve') { if (id === 'save') { c.energy = Math.min(100, c.energy + 20); c.boostMul = 0.98; c.boostUntil = this.time + 8; this.log(`${c.e.name} conserves energy`, 'choice') } return true }
    if (p.kind === 'pit') {
      if (id === 'pit') { c.pitRequest = true; c.pitDeclined = false; this.log(`${c.e.name} will pit at the line`, 'pit') }
      else if (id === 'stay') { c.pitDeclined = true; c.pitRequest = false }
      return true
    }
    return true
  }

  private grantEdge(c: CarState, mul: number, dur: number) {
    if (this.time >= c.edgeUntil || mul >= c.edgeMul) { c.edgeMul = mul; c.edgeUntil = this.time + dur }
  }

  // ------------------------------------------------------------- encounters

  private beginEncounter(att: CarState, def: CarState, approach: Approach) {
    att.chalReadyAt = this.time + RULES.challenge.cooldown; att.chalCount++
    def.immuneUntil = this.time + RULES.challenge.immunity
    const seg = this.segAt(Math.max(0, def.dist))
    if (this.isHuman(def) && !this.prompts[def.e.id]) {
      this.pending[def.e.id] = { att: att.e.id, def: def.e.id, approach, seg }
      this.prompts[def.e.id] = {
        kind: 'defend', title: `${att.e.name} challenges you!`, detail: `They are making a move ${contextHint(seg)}. How do you respond?`, opponent: att.e.name, expiresAt: this.time + 5, auto: 'auto',
        options: DEFENSES.map(d => ({ id: d, label: DEFENSE_INFO[d].label, effect: DEFENSE_INFO[d].effect, disabled: d === 'counter' && def.energy < COUNTER_COST })),
      }
      this.log(`${att.e.name} challenges ${def.e.name}`, 'encounter')
      return
    }
    const d = pickAutoDefense(this.rng, def.energy)
    this.settle(att, def, approach, d, seg, false)
  }

  private settle(att: CarState, def: CarState, approach: Approach, defense: Defense, seg: SegType, defenderChose: boolean) {
    const r = resolveEncounter(att.e.stats, approach, def.e.stats, defense, def.energy, seg, this.rng)
    if (r.counterPaid) def.energy = Math.max(0, def.energy - COUNTER_COST)
    const E = RULES.edge
    const A = APPROACH_INFO[approach].label.toLowerCase()
    if (r.outcome === 'attacker') {
      this.grantEdge(att, E.win, E.winDur); def.lineLossUntil = this.time + E.loseDur
      att.tel.encWon++; def.tel.encLost++
      this.log(`${att.e.name} wins the ${A}: ${def.e.name} loses the line`, 'encounter')
    } else if (r.outcome === 'defender') {
      att.blockUntil = this.time + E.blockDur; this.grantEdge(def, E.defendWin, E.defendWinDur)
      att.tel.encLost++; def.tel.encWon++; def.tel.encDefended++
      this.log(`${def.e.name} shuts the door on ${att.e.name}`, 'encounter')
    } else this.log(`${att.e.name} and ${def.e.name} stay side by side`, 'encounter')
    void defenderChose
  }

  private autoEncounters() {
    const order = [...this.cars].sort((a, b) => a.rank - b.rank)
    for (let i = 1; i < order.length; i++) {
      const c = order[i], tgt = order[i - 1]
      if (c.finished || !this.canChallenge(c, tgt, RULES.challenge.range)) continue
      if (this.isHuman(c) && this.prompts[c.e.id]) continue
      if (this.rng.next() > 0.04) continue
      const seg = this.segAt(Math.max(0, tgt.dist))
      const approach = pickAutoApproach(this.rng, seg)
      if (this.isHuman(c) && this.canPrompt(c)) {
        this.prompts[c.e.id] = {
          kind: 'overtake', title: 'Make a move?', detail: `${tgt.e.name} is right ahead, ${contextHint(seg)}.`, opponent: tgt.e.name, expiresAt: this.time + 6, auto: approach,
          options: [...APPROACHES.map(a => ({ id: a, label: APPROACH_INFO[a].label, effect: APPROACH_INFO[a].effect })), { id: 'hold', label: 'Stay put', effect: 'No challenge. Short rest before the next prompt.' }],
        }
        this.notePrompt(c)
      } else this.beginEncounter(c, tgt, approach)
    }
  }

  // ----------------------------------------------------------------- signal

  private updateSignal() {
    if (!this.signal && this.time >= this.nextSignalAt && this.time < this.laps * 150) {
      const rt: Record<string, number> = {}
      for (const c of this.cars) if (!this.isHuman(c)) rt[c.e.id] = 0.28 + this.rng.next() * 0.55
      this.signal = { id: ++this.signalId, opensAt: this.time, closesAt: this.time + RULES.signal.window, rt, tier: {} }
      this.log('SIGNAL! Tap now', 'signal')
    }
    const s = this.signal
    if (s && this.time >= s.closesAt) {
      const S = RULES.signal
      for (const c of this.cars) {
        if (c.finished) continue
        if (s.tier[c.e.id]) continue // already applied at tap
        const rt = s.rt[c.e.id] ?? S.auto
        this.applySignal(c, rt, false)
      }
      this.signal = null
      this.nextSignalAt = this.time + S.every + this.rng.next() * S.jitter
    }
  }
  private tierOf(rt: number): SignalTier { return rt < RULES.signal.perfect ? 'perfect' : rt < RULES.signal.good ? 'good' : 'slow' }
  private applySignal(c: CarState, rt: number, manual: boolean) {
    const S = RULES.signal, tier = this.tierOf(rt)
    if (this.signal) this.signal.tier[c.e.id] = tier
    if (tier === 'perfect') this.grantEdge(c, S.perfectMul, S.perfectDur)
    else if (tier === 'good') this.grantEdge(c, S.goodMul, S.goodDur)
    if (manual) { c.tel.signalTaps++; if (tier === 'perfect') c.tel.signalPerfect++; c.tel.signalBest = Math.min(c.tel.signalBest, rt); this.lastSignal[c.e.id] = { rt, tier }; this.log(`${c.e.name} reacts in ${(rt * 1000).toFixed(0)} ms (${tier})`, 'signal') }
  }
  private doReact(c: CarState): boolean {
    const s = this.signal; if (!s || s.tier[c.e.id]) return false
    this.applySignal(c, Math.max(0.08, this.time - s.opensAt), true); return true
  }

  // ----------------------------------------------------------------- prompts

  private canPrompt(c: CarState) {
    return !this.prompts[c.e.id] && c.promptCount < (this.opts.maxPrompts ?? 10) && this.time - c.lastPromptAt >= 10 && this.time >= 12
  }
  private notePrompt(c: CarState) { c.promptCount++; c.lastPromptAt = this.time }

  private maybePrompt() {
    for (const me of this.cars) {
      if (!this.isHuman(me) || me.finished || !this.canPrompt(me)) continue
      const mk = (kind: PromptKind, title: string, detail: string, options: Prompt['options'], auto = 'hold') => {
        this.prompts[me.e.id] = { kind, title, detail, options, auto, expiresAt: this.time + 6 }; this.notePrompt(me)
      }
      const seg = this.nextSegIn(me.dist, 80)
      const toLine = this.lapLen - (Math.max(0, me.dist) % this.lapLen)
      if (me.lap < this.laps && !me.pitRequest && !me.pitDeclined && (me.tyre < 40 || me.damage > 25) && toLine < this.lapLen * 0.4) {
        mk('pit', 'Pit and repair?', `Tyres ${Math.round(me.tyre)}%, damage ${Math.round(me.damage)}%. The pit lane is at the start/finish line.`, [
          { id: 'pit', label: 'Pit this lap', effect: `Fresh tyres and repairs, about ${RULES.pit.time + 2}s lost` },
          { id: 'stay', label: 'Stay out', effect: 'Keep going on worn tyres' }], 'hold')
      } else if ((seg === 'straight' || seg === 'climb') && this.canBoost(me) && me.energy >= 40) {
        mk('boost', 'Boost on the straight?', 'Open road ahead: boosting here pays off most.', [
          { id: 'boost', label: 'BOOST NOW', effect: `+6% pace for ${RULES.boost.dur}s, uses ${RULES.boost.cost} energy` }, { id: 'hold', label: 'Save it', effect: 'No change' }])
      } else if (me.energy < 35) {
        mk('conserve', 'Energy running low', 'Recover some energy?', [
          { id: 'save', label: 'Conserve', effect: 'Recover 20 energy, -2% pace for 8s' }, { id: 'hold', label: 'Keep pushing', effect: 'No change' }])
      }
    }
  }

  // -------------------------------------------------------------------- step

  step() {
    if (this.phase === 'finished') return
    this.stepNo++
    if (this.phase === 'countdown') {
      this.countdown -= DT
      if (this.countdown <= 0) { this.phase = 'racing'; this.log('GO!', 'info') }
      return
    }
    this.time += DT
    const total = this.lapLen * this.laps
    this.updateSignal()
    for (const c of this.cars) {
      if (c.finished) continue
      const s = c.e.stats
      const seg = this.segAt(Math.max(0, c.dist))
      let mul = 1 + c.e.skill + c.form
      if (this.time < c.boostUntil) mul *= 1 + (c.boostMul - 1) * BOOST_FIT[seg]
      if (this.time < c.edgeUntil) mul *= c.edgeMul
      if (this.time < c.lineLossUntil) mul *= RULES.edge.lose
      if (this.time < c.blockUntil) mul *= RULES.edge.block
      if (this.time < c.slowUntil) mul *= 0.85
      if (c.energy < 10) mul *= 0.97
      mul *= 1 - RULES.tyre.penalty * Math.pow(1 - c.tyre / 100, 2.5) - c.damage * 0.0008
      if (c.gapAhead > 0 && c.gapAhead < RULES.draft.gap && (seg === 'straight' || seg === 'fast') && this.time > 3) { mul *= RULES.draft.mul; c.tel.draftSeconds += DT }
      let target = targetSpeed(seg, s) * mul
      // Baseline policy for EVERY car, human or bot: boost on straights when energy allows.
      if (seg === 'straight' && c.energy > 50 && this.canBoost(c) && this.rng.next() < 0.01) this.doBoost(c, RULES.boost.autoMul, false)
      target *= 1 + (this.rng.next() - 0.5) * 0.02
      // Rare mistakes: less likely with high Handling. They add a little damage.
      if ((seg === 'slow' || seg === 'fast' || seg === 'rough') && this.time > c.slowUntil && this.rng.next() < 0.0012 * (1.3 - s.handling / 80)) {
        c.slowUntil = this.time + 2.5; c.damage = Math.min(40, c.damage + 5 + this.rng.next() * 5); this.log(`${c.e.name} runs wide`, 'mistake')
      }
      const inPit = this.time < c.pitUntil
      if (inPit) target = Math.min(target, RULES.pit.speed)
      const acc = PHYS.accBase + PHYS.accPer * s.accel
      const dec = PHYS.decBase + PHYS.decPer * s.braking
      const dv = target - c.speed
      c.speed += Math.max(-dec * DT, Math.min(acc * DT, dv))
      if (c.speed < 8) c.speed = 8
      const moved = c.speed * DT
      c.dist += moved
      // Tyres wear with distance, more in corners and rough sections, a bit more while boosting; grip helps.
      if (!inPit) c.tyre = Math.max(0, c.tyre - (moved * 100 / (this.lapLen * RULES.tyre.wearLaps)) * 1 * WEAR_SEG[seg] * this.wearNorm * (this.time < c.boostUntil ? 1.1 : 1))
      // Energy: slow regen, faster with Reliability; trailing cars recover a little faster (catch-up without punishing leaders).
      const trailing = c.rank > this.cars.length / 2 ? 1.15 : 1
      c.energy = Math.min(100, c.energy + (0.9 + s.reliability * 0.02) * DT * trailing)
      // Telemetry
      const t = c.tel; if (c.speed > t.topSpeed) t.topSpeed = c.speed
      t.speedSum += c.speed; t.speedN++
      if (c.speed < ACCEL_FROM) c.accT0 = -1
      else if (c.accT0 < 0 && c.speed < ACCEL_TO) c.accT0 = this.time
      if (c.accT0 >= 0 && c.speed >= ACCEL_TO) { if (this.time - c.accT0 < 15) t.accelSamples.push(this.time - c.accT0); c.accT0 = -1 }
      const frac = (Math.max(0, c.dist) % this.lapLen) / this.lapLen
      const sec = Math.min(2, Math.floor(frac * 3))
      if (sec !== c.sectorIdx) {
        const st = this.time - c.sectorStartT
        if (!t.sectorTimes[c.lap - 1]) t.sectorTimes[c.lap - 1] = []
        t.sectorTimes[c.lap - 1][c.sectorIdx] = st; if (st < t.sectorBest[c.sectorIdx]) t.sectorBest[c.sectorIdx] = st
        c.sectorIdx = sec; c.sectorStartT = this.time
      }
      const lapNow = Math.min(this.laps, Math.floor(Math.max(0, c.dist) / this.lapLen) + 1)
      if (lapNow > c.lap) {
        const lt = this.time - c.lapStartT; c.lapStartT = this.time
        t.laps.push(lt)
        if (lt < c.bestLap) c.bestLap = lt
        if (lt < this.fastestLap.t) { this.fastestLap = { name: c.e.name, t: lt }; this.log(`Fastest lap: ${c.e.name} ${lt.toFixed(1)}s`, 'fast') }
        c.lap = lapNow
        // Pit lane is at the line. Baseline policy applies to every car; a human can decline via the prompt.
        const wants = c.pitRequest || (!c.pitDeclined && (c.tyre < RULES.tyre.autoPitBelow || c.damage > RULES.tyre.autoRepairAbove))
        if (wants) { c.pitUntil = this.time + RULES.pit.time; c.tyre = 100; c.damage = 0; c.pitRequest = false; t.pits++; this.log(`${c.e.name} pits`, 'pit') }
        c.pitDeclined = false
        if (c.e.isPlayer) this.log(`${c.e.name} starts lap ${lapNow}/${this.laps}`, 'lap')
        if (lapNow === this.laps && c.e.isPlayer) this.log('Final lap!', 'lap')
      }
      if (c.dist >= total) {
        c.finished = true
        c.finishT = this.time - (c.dist - total) / Math.max(1, c.speed)
        t.laps.push(this.time - c.lapStartT)
        this.finishOrder.push(c)
        this.log(`${c.e.name} finishes P${this.finishOrder.length}`, 'finish')
      }
    }
    this.updateRanks()
    this.autoEncounters()
    this.maybePrompt()
    for (const [id, p] of Object.entries(this.prompts)) if (this.time >= p.expiresAt) this.resolvePrompt(this.car(id)!, 'auto')
    const done = this.cars.every(c => c.finished)
    if (done || this.time >= MAX_TIME) this.finish()
  }

  private updateRanks() {
    const order = [...this.cars].sort((a, b) => (a.finished && b.finished ? a.finishT - b.finishT : a.finished ? -1 : b.finished ? 1 : b.dist - a.dist))
    order.forEach((c, i) => {
      c.prevRank = c.rank; c.rank = i + 1
      if (c.prevRank !== c.rank && this.phase === 'racing' && !c.finished && this.time > 2) {
        c.trend = c.prevRank - c.rank
        if (c.trend > 0) {
          c.tel.passes++
          const passed = order[i + 1]
          if (passed && (c.e.isPlayer || c.rank <= 3)) this.log(`${c.e.name} passes ${passed.e.name} for P${c.rank}`, 'pass')
        }
      }
      const ahead = order[i - 1]
      c.gapAhead = ahead && !ahead.finished ? this.gap(c, ahead) : 0
    })
  }

  /** Force a completed state: anything unfinished is ranked by distance. Guarantees termination. */
  finish() {
    if (this.phase === 'finished') return
    const rest = this.cars.filter(c => !c.finished).sort((a, b) => b.dist - a.dist)
    for (const c of rest) { c.finished = true; c.finishT = MAX_TIME + (this.lapLen * this.laps - c.dist) / 50; this.finishOrder.push(c) }
    this.updateRanks()
    this.phase = 'finished'
    this.log('Race complete', 'finish')
  }

  /** Headless: run to completion with baseline choices. Used by tests and the fairness harness. */
  runToEnd() { let g = 0; while (this.phase !== 'finished' && g++ < 20000) this.step(); if (this.phase !== 'finished') this.finish(); return this.finishOrder }

  /** Per-car summary for the Console dashboard. */
  telemetry(id: string) {
    const c = this.car(id); if (!c) return null
    const t = c.tel
    const acc = t.accelSamples.length ? t.accelSamples.reduce((a, b) => a + b, 0) / t.accelSamples.length : 0
    return {
      finalPos: this.finishOrder.indexOf(c) + 1, grid: c.grid, laps: t.laps.slice(), bestLap: t.laps.length ? Math.min(...t.laps) : 0,
      sectorBest: t.sectorBest.map(x => (isFinite(x) ? x : 0)), topSpeed: t.topSpeed, avgSpeed: t.speedN ? t.speedSum / t.speedN : 0,
      accelTime: acc, boosts: t.boosts, encWon: t.encWon, encLost: t.encLost, passes: t.passes, pits: t.pits,
      draftSeconds: t.draftSeconds, signalPerfect: t.signalPerfect, manualBoosts: t.manualBoosts, actions: t.actions, signalBest: isFinite(t.signalBest) ? t.signalBest : 0, signalTaps: t.signalTaps, totalTime: c.finishT,
    }
  }

  /**
   * Re-run a race from entrants + seed + the logged human actions. Used by the server to verify a client's claimed
   * result and by tests to prove determinism. Returns the finished race.
   */
  static replay(entrants: Entrant[], opts: RaceOptions, log: LoggedAction[]): Race {
    const r = new Race(entrants, opts)
    const byStep = new Map<number, LoggedAction[]>()
    for (const l of log) { const a = byStep.get(l.n) ?? []; a.push(l); byStep.set(l.n, a) }
    let g = 0
    while (r.phase !== 'finished' && g++ < 20000) {
      for (const l of byStep.get(r.stepNo) ?? []) { const c = r.car(l.car); if (c && !c.finished) { r.inputs.push(l); r.apply(c, l.a) } }
      r.step()
    }
    if (r.phase !== 'finished') r.finish()
    return r
  }
}
