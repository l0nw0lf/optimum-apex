// Game state. LOCAL/DEMO persistence: everything lives in this browser's localStorage.
// All mutations go through actions that validate balance, level and ownership (the same rules a server would enforce).
import { useSyncExternalStore } from 'react'
import { CARS, carById } from '../data/cars'
import { UPGRADES } from '../data/upgrades'
import { TRACKS, trackById } from '../data/tracks'
import { CATALOG, type CosCat, type Item } from '../data/cosmetics'
import { ACHIEVEMENTS, QUESTS, DAILY_COUNT, WEEKLY_COUNT, xpForLevel, type Metric } from '../data/progress'
import { ECON, SEASON_MILESTONES, BLOCK_MILESTONES, raceReward, seasonIdOf } from '../data/economy'
import { newOwnedCar, type OwnedCar, type Cosmetics } from '../game/garage'
import { makeRng, hashString } from '../game/rng'

export interface Tx { id: number; t: number; label: string; credits: number }
export interface RaceRecord { id: number; t: number; trackId: string; pos: number; field: number; credits: number; xp: number; carName: string; team?: boolean; teamWon?: boolean; mode: string; fragments: number; seasonPoints: number; reduced: boolean; /** true only when a server replayed and confirmed the race */ verified: boolean }
export interface TelRecord { id: number; t: number; trackId: string; pos: number; field: number; grid: number; laps: number[]; bestLap: number; sectorBest: number[]; topSpeed: number; avgSpeed: number; accelTime: number; boosts: number; encWon: number; encLost: number; passes: number; pits: number; signalBest: number; draftSeconds: number; totalTime: number }
export interface TrackRecords { bestLap: number; topSpeed: number; bestAccel: number; bestFinish: number; races: number; sectorBest: number[] }
export interface QuestState { id: string; progress: number; claimed: boolean }
export interface RaceTelemetry { grid: number; laps: number[]; bestLap: number; sectorBest: number[]; topSpeed: number; avgSpeed: number; accelTime: number; boosts: number; encWon: number; encLost: number; passes: number; pits: number; draftSeconds: number; signalPerfect: number; manualBoosts: number; actions: number; signalBest: number; totalTime: number }
export interface State {
  profile: { name: string; avatar: string; mode: 'guest' | 'demo'; starterCarId: string; starterMode: 'picked' | 'random'; starterSeed: number; freeSwapUsed: boolean; playerId: string } | null
  credits: number; xp: number; level: number; trophies: number
  fragments: number; blocks: number
  cars: OwnedCar[]; activeCarId: string
  ownedTracks: string[]; ownedItems: Record<string, true>
  ledger: Tx[]; history: RaceRecord[]; telemetry: TelRecord[]; records: Record<string, TrackRecords>
  stats: { races: number; wins: number; podiums: number; byTrack: Record<string, number> }
  achievements: Record<string, true>
  quests: { day: string; week: string; daily: QuestState[]; weekly: QuestState[] }
  season: { id: string; points: number; wins: number; podiums: number; races: number }
  seasonHistory: { id: string; points: number; wins: number; podiums: number; races: number }[]
  daily: { day: string; races: number }
  settings: { sound: boolean; music: number; sfx: number; reducedMotion: boolean; lowFx: boolean }
  tutorialDone: boolean; tutorialStep: number; txSeq: number
}
const KEY = 'optimum-racing-v1'
const OLD_KEY = 'apex-launchpad-v1'
const today = () => new Date().toISOString().slice(0, 10)
/** Monday of the current UTC week as YYYY-MM-DD. */
export const weekKey = (d = new Date()) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10) }
const initial = (): State => ({
  profile: null, credits: ECON.startBalance, xp: 0, level: 1, trophies: 0, fragments: 0, blocks: 0, cars: [], activeCarId: '', ownedTracks: ['city'], ownedItems: {},
  ledger: [], history: [], telemetry: [], records: {}, stats: { races: 0, wins: 0, podiums: 0, byTrack: {} }, achievements: {},
  quests: { day: '', week: '', daily: [], weekly: [] }, season: { id: seasonIdOf(), points: 0, wins: 0, podiums: 0, races: 0 }, seasonHistory: [],
  daily: { day: today(), races: 0 }, settings: { sound: true, music: 0.5, sfx: 0.8, reducedMotion: false, lowFx: false }, tutorialDone: false, tutorialStep: 0, txSeq: 1,
})
/** Load, migrating the pre-Optimum save (coins/gems/challenges) to the single-currency format. */
export function migrateSave(j: Record<string, unknown>): State {
      j = { ...j }
      if (j.credits === undefined && typeof j.coins === 'number') j.credits = j.coins
      delete j.coins; delete j.gems; delete j.challenges
      if (Array.isArray(j.ledger)) j.ledger = (j.ledger as Record<string, unknown>[]).map(t => ({ id: t.id, t: t.t, label: t.label, credits: (t.credits as number) ?? (t.coins as number) ?? 0 }))
      if (Array.isArray(j.history)) j.history = (j.history as Record<string, unknown>[]).map(h => ({ fragments: 0, seasonPoints: 0, reduced: false, verified: false, ...h, credits: (h.credits as number) ?? (h.coins as number) ?? 0 }))
      const base = initial(); const st = j.settings as Partial<State['settings']> | undefined
      return { ...base, ...(j as object), settings: { ...base.settings, ...(st ?? {}) } } as State
}
function load(): State {
  try { const raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY); if (raw) return migrateSave(JSON.parse(raw)) } catch { /* ignore */ }
  return initial()
}
let state: State = load()
const subs = new Set<() => void>()
function commit(next: State) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* storage full or blocked: keep in memory */ }
  subs.forEach(f => f())
}
export function useGame(): State { return useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => state) }
export const getState = () => state
export type Result = { ok: true; msg?: string } | { ok: false; error: string }
const fail = (error: string): Result => ({ ok: false, error })

const pickQuests = (period: 'daily' | 'weekly', n: number, seed: string): QuestState[] => {
  const rng = makeRng(hashString(seed)); const pool = QUESTS.filter(q => q.period === period); const out: QuestState[] = []
  for (let i = 0; i < n && pool.length; i++) { const k = rng.int(pool.length); out.push({ id: pool.splice(k, 1)[0].id, progress: 0, claimed: false }) }
  return out
}
function ensureQuests(s: State): State {
  const d = today(), w = weekKey(); let n = s
  if (n.quests.day !== d || !n.quests.daily.length) n = { ...n, quests: { ...n.quests, day: d, daily: pickQuests('daily', DAILY_COUNT, 'd' + d + (n.profile?.playerId ?? '')) }, daily: n.daily.day === d ? n.daily : { day: d, races: 0 } }
  if (n.quests.week !== w || !n.quests.weekly.length) n = { ...n, quests: { ...n.quests, week: w, weekly: pickQuests('weekly', WEEKLY_COUNT, 'w' + w + (n.profile?.playerId ?? '')) } }
  const sid = seasonIdOf()
  if (n.season.id !== sid) n = { ...n, seasonHistory: [n.season, ...n.seasonHistory].slice(0, 12), season: { id: sid, points: 0, wins: 0, podiums: 0, races: 0 } }
  return n
}
function addTx(s: State, label: string, credits: number): State {
  const tx: Tx = { id: s.txSeq, t: Date.now(), label, credits }
  return { ...s, credits: s.credits + credits, ledger: [tx, ...s.ledger].slice(0, 120), txSeq: s.txSeq + 1 }
}
function unlock(s: State, id: string): State {
  if (s.achievements[id]) return s
  const a = ACHIEVEMENTS.find(x => x.id === id); if (!a) return s
  let n = { ...s, achievements: { ...s.achievements, [id]: true as const } }
  n = addTx(n, `Achievement: ${a.name}`, a.credits)
  pushToast(`${a.icon} Achievement: ${a.name}`)
  return n
}
function levelUp(s: State): State {
  let n = s
  while (n.xp >= xpForLevel(n.level)) {
    n = { ...n, xp: n.xp - xpForLevel(n.level), level: n.level + 1 }
    n = addTx(n, `Level ${n.level} reward`, ECON.levelReward(n.level))
    pushToast(`Level up! You are level ${n.level}`)
  }
  return n
}

// ----- toasts (UI feedback) -----
export interface Toast { id: number; text: string }
let toasts: Toast[] = []; let toastSeq = 1; const tsubs = new Set<() => void>()
export function pushToast(text: string) { const t = { id: toastSeq++, text }; toasts = [...toasts, t]; tsubs.forEach(f => f()); setTimeout(() => { toasts = toasts.filter(x => x.id !== t.id); tsubs.forEach(f => f()) }, 3200) }
export function useToasts() { return useSyncExternalStore(f => { tsubs.add(f); return () => { tsubs.delete(f) } }, () => toasts) }

// ----- ownership helpers -----
export const itemKey = (cat: CosCat, id: string) => `${cat}:${id}`
export const findItem = (cat: CosCat, id: string): Item | undefined => CATALOG[cat].find(i => i.id === id)
export function itemOwned(s: State, cat: CosCat, id: string) {
  const it = findItem(cat, id); if (!it) return false
  return !!s.ownedItems[itemKey(cat, id)] || (it.price === 0 && !it.exclusive)
}
export function itemLockReason(s: State, cat: CosCat, id: string, familyOf?: string): string | null {
  const it = findItem(cat, id); if (!it) return 'Unknown item'
  if (it.exclusive) return `Earn it: ${it.exclusive}`
  if (it.families && familyOf && !it.families.includes(familyOf)) return 'Not available for this body'
  if (it.level && s.level < it.level) return `Reach level ${it.level}`
  return null
}

export const actions = {
  /** Create the account/profile. Demo only: no passwords, nothing leaves this device. */
  createProfile(name: string, avatar: string, mode: 'guest' | 'demo', starter: string | 'random'): Result {
    const nm = name.trim().slice(0, 16)
    if (nm.length < 2) return fail('Pick a display name with at least 2 characters')
    const seed = (Math.random() * 2 ** 32) >>> 0
    const starters = CARS.filter(c => c.isStarter)
    const id = starter === 'random' ? starters[makeRng(seed).int(starters.length)].id : starter
    if (!starters.some(c => c.id === id)) return fail('Choose one of the starter cars')
    const car = newOwnedCar(id)
    let n: State = { ...initial(), profile: { name: nm, avatar, mode, starterCarId: id, starterMode: starter === 'random' ? 'random' : 'picked', starterSeed: seed, freeSwapUsed: false, playerId: 'p' + seed.toString(36) }, cars: [car], activeCarId: car.id }
    n = addTx(n, 'Starting balance', 0)
    n = ensureQuests(n)
    commit(n); return { ok: true }
  },
  /** One free swap to a different starter body before the first race completes. */
  swapStarter(modelId: string): Result {
    const s = state; if (!s.profile) return fail('No profile')
    if (s.profile.freeSwapUsed || s.stats.races > 0) return fail('The free starter swap is no longer available')
    if (!carById(modelId)?.isStarter) return fail('Not a starter car')
    if (modelId === s.profile.starterCarId) return fail('You already have this starter')
    const car = newOwnedCar(modelId)
    commit({ ...s, cars: [car, ...s.cars.slice(1)], activeCarId: car.id, profile: { ...s.profile, starterCarId: modelId, freeSwapUsed: true } }); return { ok: true }
  },
  setActive(id: string) { if (state.cars.some(c => c.id === id)) commit({ ...state, activeCarId: id }) },
  buyUpgrade(carId: string, catId: string): Result {
    const s = state; const car = s.cars.find(c => c.id === carId); const cat = UPGRADES.find(u => u.id === catId)
    if (!car || !cat) return fail('Unknown car or upgrade')
    const tier = car.upgrades[catId] ?? 0
    if (tier >= cat.costs.length) return fail('Already at max tier')
    const cost = cat.costs[tier]
    if (s.credits < cost) return fail(`Not enough coins (need ${cost - s.credits} more)`)
    let n = { ...s, cars: s.cars.map(c => c.id === carId ? { ...c, upgrades: { ...c.upgrades, [catId]: tier + 1 } } : c) }
    n = addTx(n, `${cat.name} tier ${tier + 1}`, -cost); n = unlock(n, 'upgrader'); commit(n); return { ok: true }
  },
  buyItem(cat: CosCat, id: string, familyOf?: string): Result {
    const s = state; const it = findItem(cat, id); if (!it) return fail('Unknown item')
    if (itemOwned(s, cat, id)) return fail('You already own this')
    const lock = itemLockReason(s, cat, id, familyOf); if (lock) return fail(lock)
    if (s.credits < it.price) return fail(`Not enough coins (need ${it.price - s.credits} more)`)
        let n: State = { ...s, ownedItems: { ...s.ownedItems, [itemKey(cat, id)]: true } }
    n = addTx(n, `Bought ${it.name}`, -it.price); n = unlock(n, 'stylist'); commit(n); return { ok: true }
  },
  equip(carId: string, cat: CosCat, id: string): Result {
    const s = state; const car = s.cars.find(c => c.id === carId); if (!car) return fail('Unknown car')
    if (!itemOwned(s, cat, id)) return fail('Buy this item first')
    const m = carById(car.modelId); const lock = itemLockReason(s, cat, id, m.family); if (lock) return fail(lock)
    const keyMap: Record<CosCat, keyof Cosmetics> = { paint: 'paint', finish: 'finish', wheel: 'wheel', rim: 'rim', spoiler: 'spoiler', decal: 'decal', livery: 'livery', kit: 'kit', conversion: 'conversion' }
    commit({ ...s, cars: s.cars.map(c => c.id === carId ? { ...c, cosmetics: { ...c.cosmetics, [keyMap[cat]]: id } } : c) }); return { ok: true }
  },
  setAccent(carId: string, color: string) { commit({ ...state, cars: state.cars.map(c => c.id === carId ? { ...c, cosmetics: { ...c.cosmetics, accent: color } } : c) }) },
  resetToStock(carId: string) { commit({ ...state, cars: state.cars.map(c => c.id === carId ? { ...c, cosmetics: { paint: '#d9d4ec', accent: '#2b2f4a', finish: 'matte', wheel: 'stock', rim: '#1d1f30', spoiler: 'stock', decal: 'none', livery: 'none', kit: 'stock', conversion: 'none' } } : c) }) },
  restoreBody(carId: string) { commit({ ...state, cars: state.cars.map(c => c.id === carId ? { ...c, cosmetics: { ...c.cosmetics, conversion: 'none' } } : c) }) },
  saveLoadout(carId: string): Result {
    const car = state.cars.find(c => c.id === carId); if (!car) return fail('Unknown car')
    if (car.loadouts.length >= 3) return fail('You can keep 3 saved looks per car')
    commit({ ...state, cars: state.cars.map(c => c.id === carId ? { ...c, loadouts: [...c.loadouts, { ...c.cosmetics }] } : c) }); return { ok: true }
  },
  applyLoadout(carId: string, idx: number) { commit({ ...state, cars: state.cars.map(c => c.id === carId && c.loadouts[idx] ? { ...c, cosmetics: { ...c.loadouts[idx] } } : c) }) },
  buyCar(modelId: string): Result {
    const s = state; const m = carById(modelId); if (!m) return fail('Unknown car')
    if (s.cars.some(c => c.modelId === modelId)) return fail('You already own this car')
    const price = ECON.carPrice
    if (s.credits < price) return fail(`Not enough coins (need ${price - s.credits} more)`)
    const car = newOwnedCar(modelId)
    let n: State = { ...s, cars: [...s.cars, car] }
    n = addTx(n, `Bought ${m.name}`, -price)
    if (n.cars.length >= 2) n = unlock(n, 'garage_two')
    commit(n); return { ok: true }
  },
  buyTrack(id: string): Result {
    const s = state; const t = TRACKS.find(x => x.id === id); if (!t) return fail('Unknown track')
    if (s.ownedTracks.includes(id)) return fail('You already own this track')
    if (s.level < t.unlockLevel) return fail(`Reach level ${t.unlockLevel} first`)
    if (s.credits < t.price) return fail(`Not enough coins (need ${t.price - s.credits} more)`)
    let n: State = { ...s, ownedTracks: [...s.ownedTracks, id] }
    n = addTx(n, `Unlocked ${t.name}`, -t.price); n = unlock(n, 'track_owner'); commit(n); return { ok: true }
  },
  /** Apply a finished race. Rewards are computed here from the result (never supplied by the UI).
   *  `verified` is only ever true when a server replayed the race; local results are marked unverified. */
  applyRace(r: { trackId: string; pos: number; field: number; mode: string; team?: boolean; teamWon?: boolean; usedChoice?: boolean; tel?: RaceTelemetry | null; verified?: boolean }): RaceRecord {
    let s = ensureQuests(state)
    const t = trackById(r.trackId); const car = s.cars.find(c => c.id === s.activeCarId)!
    const day = today(); const daily = s.daily.day === day ? s.daily : { day, races: 0 }
    const rw = raceReward({ pos: r.pos, field: r.field, difficulty: t.difficulty, teamWon: r.teamWon, racesToday: daily.races })
    const tel = r.tel ?? null; const used = r.usedChoice ?? (tel ? tel.actions > 0 : false)
    const F = ECON.fragments
    const frags = F.perFinish + (r.pos <= 3 ? F.perPodium : 0) + Math.min(2, tel?.signalPerfect ?? 0) * F.perPerfectSignal + (r.team ? F.perTeamRace : 0)
    const rec: RaceRecord = { id: s.txSeq, t: Date.now(), trackId: r.trackId, pos: r.pos, field: r.field, credits: rw.credits, xp: rw.xp, carName: carById(car.modelId).name, team: r.team, teamWon: r.teamWon, mode: r.mode, fragments: frags, seasonPoints: rw.seasonPoints, reduced: rw.reduced, verified: !!r.verified }
    s = { ...s, daily: { day, races: daily.races + 1 }, xp: s.xp + rw.xp, trophies: s.trophies + rw.trophies, history: [rec, ...s.history].slice(0, 40),
      stats: { races: s.stats.races + 1, wins: s.stats.wins + (r.pos === 1 ? 1 : 0), podiums: s.stats.podiums + (r.pos <= 3 ? 1 : 0), byTrack: { ...s.stats.byTrack, [r.trackId]: (s.stats.byTrack[r.trackId] ?? 0) + 1 } },
      season: { ...s.season, points: s.season.points + rw.seasonPoints, wins: s.season.wins + (r.pos === 1 ? 1 : 0), podiums: s.season.podiums + (r.pos <= 3 ? 1 : 0), races: s.season.races + 1 } }
    s = addTx(s, `Race: P${r.pos} on ${t.name}`, rw.credits)
    // telemetry + personal records (Console)
    if (tel) {
      const tr: TelRecord = { id: rec.id, t: rec.t, trackId: r.trackId, pos: r.pos, field: r.field, grid: tel.grid, laps: tel.laps, bestLap: tel.bestLap, sectorBest: tel.sectorBest, topSpeed: tel.topSpeed, avgSpeed: tel.avgSpeed, accelTime: tel.accelTime, boosts: tel.boosts, encWon: tel.encWon, encLost: tel.encLost, passes: tel.passes, pits: tel.pits, signalBest: tel.signalBest, draftSeconds: tel.draftSeconds, totalTime: tel.totalTime }
      const old = s.records[r.trackId]
      const best = (a: number, b: number) => (a > 0 && b > 0 ? Math.min(a, b) : a > 0 ? a : b)
      const recs: TrackRecords = { bestLap: best(old?.bestLap ?? 0, tel.bestLap), topSpeed: Math.max(old?.topSpeed ?? 0, tel.topSpeed), bestAccel: best(old?.bestAccel ?? 0, tel.accelTime), bestFinish: old?.bestFinish ? Math.min(old.bestFinish, r.pos) : r.pos, races: (old?.races ?? 0) + 1, sectorBest: [0, 1, 2].map(i => best(old?.sectorBest[i] ?? 0, tel.sectorBest[i] ?? 0)) }
      s = { ...s, telemetry: [tr, ...s.telemetry].slice(0, 40), records: { ...s.records, [r.trackId]: recs } }
    }
    // quests
    const delta: Partial<Record<Metric, number>> = { races: 1, top5: r.pos <= 5 ? 1 : 0, podiums: r.pos <= 3 ? 1 : 0, wins: r.pos === 1 ? 1 : 0, signals: tel?.signalPerfect ?? 0, encWins: tel?.encWon ?? 0, boosts: tel?.manualBoosts ?? 0, passes: tel?.passes ?? 0, pitStops: tel?.pits ?? 0, fragments: frags, [`track:${r.trackId}`]: 1 }
    const bump = (list: QuestState[]) => list.map(q => { const d = QUESTS.find(x => x.id === q.id); const add = d ? delta[d.metric] ?? 0 : 0; return add ? { ...q, progress: q.progress + add } : q })
    s = { ...s, quests: { ...s.quests, daily: bump(s.quests.daily), weekly: bump(s.quests.weekly) } }
    // fragments combine into blocks (RLNC-inspired collectible)
    s = { ...s, fragments: s.fragments + frags }
    while (s.fragments >= F.perBlock) {
      s = { ...s, fragments: s.fragments - F.perBlock, blocks: s.blocks + 1 }; s = addTx(s, 'Coded block assembled', F.blockReward); pushToast(`🧩 Coded block assembled: +${F.blockReward} ${'credits'}`)
      s = unlock(s, 'first_block')
    }
    for (const m of BLOCK_MILESTONES) if (s.blocks >= m.blocks && !s.ownedItems[m.item]) { s = { ...s, ownedItems: { ...s.ownedItems, [m.item]: true } }; pushToast(`Unlocked: ${m.label}`) }
    for (const m of SEASON_MILESTONES) if (s.season.points >= m.points && !s.ownedItems[m.item]) { s = { ...s, ownedItems: { ...s.ownedItems, [m.item]: true } }; pushToast(`Unlocked: ${m.label}`) }
    s = unlock(s, 'first_race'); if (r.pos === 1) s = unlock(s, 'first_win'); if (r.pos <= 3) s = unlock(s, 'podium')
    if (s.stats.races >= 10) s = unlock(s, 'ten_races'); if (r.teamWon) s = unlock(s, 'team_win'); if (used) s = unlock(s, 'strategist'); if ((tel?.signalPerfect ?? 0) > 0) s = unlock(s, 'sharp')
    s = levelUp(s); commit(s); return rec
  },
  claimQuest(id: string): Result {
    const s = ensureQuests(state); const list = s.quests.daily.some(q => q.id === id) ? 'daily' : s.quests.weekly.some(q => q.id === id) ? 'weekly' : null
    const def = QUESTS.find(c => c.id === id); if (!list || !def) return fail('Unknown quest')
    const st = s.quests[list].find(q => q.id === id)!
    if (st.claimed) return fail('Already claimed'); if (st.progress < def.goal) return fail('Not finished yet')
    let n: State = { ...s, quests: { ...s.quests, [list]: s.quests[list].map(q => q.id === id ? { ...q, claimed: true } : q) } }
    n = addTx(n, `Quest: ${def.text}`, def.credits); commit(n); return { ok: true }
  },
  finishTutorial() { commit({ ...state, tutorialDone: true }) },
  setTutorialStep(n: number) { commit({ ...state, tutorialStep: n }) },
  setSetting<K extends keyof State['settings']>(k: K, v: State['settings'][K]) { commit({ ...state, settings: { ...state.settings, [k]: v } }) },
  refreshQuests() { const n = ensureQuests(state); if (n !== state) commit(n) },
  resetAll() { try { localStorage.removeItem(KEY); localStorage.removeItem(OLD_KEY) } catch { /* noop */ } commit(initial()) },
}
/** True when any quest is finished but not yet claimed (drives the dot on the + button). */
export const questsClaimable = (s: State) => [...s.quests.daily, ...s.quests.weekly].some(q => !q.claimed && q.progress >= (QUESTS.find(d => d.id === q.id)?.goal ?? Infinity))
export const activeCar = (s: State) => s.cars.find(c => c.id === s.activeCarId) ?? s.cars[0]
