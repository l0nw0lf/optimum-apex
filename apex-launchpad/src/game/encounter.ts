/**
 * Racing Encounters: an arcade, non-violent "challenge" between two cars.
 *
 * An ATTACKER picks an approach (Lunge / Dive / Line). The DEFENDER, who only sees where on the track it is
 * happening, picks a response (Defend / Hold / Brake / Accelerate / Counter). The outcome depends on BOTH choices,
 * the cars' stats, the track context and a little luck. There is no contact and no damage: a win gives a short,
 * bounded speed edge and the loser "loses the line" for a moment.
 *
 * Fairness rules (enforced in sim.ts): attacker cooldown, defender immunity window, per-race cap, counter costs energy.
 * This module is pure so the server can replay exactly the same resolution.
 */
import type { Stats } from '../data/cars'
import type { SegType } from '../data/tracks'
import type { Rng } from './rng'

export type Approach = 'lunge' | 'dive' | 'line'
export type Defense = 'defend' | 'hold' | 'brake' | 'accelerate' | 'counter'
export const APPROACHES: Approach[] = ['lunge', 'dive', 'line']
export const DEFENSES: Defense[] = ['defend', 'hold', 'brake', 'accelerate', 'counter']
export const COUNTER_COST = 20

export const APPROACH_INFO: Record<Approach, { label: string; effect: string }> = {
  lunge: { label: 'Lunge', effect: 'Out-accelerate on the exit. Best on straights.' },
  dive: { label: 'Late dive', effect: 'Out-brake into the corner. Best in braking zones.' },
  line: { label: 'Inside line', effect: 'Out-corner them. Best through bends.' },
}
export const DEFENSE_INFO: Record<Defense, { label: string; effect: string }> = {
  defend: { label: 'Defend', effect: 'Cover the line. Strong against an inside line.' },
  hold: { label: 'Hold', effect: 'No change. Weakest option, costs nothing.' },
  brake: { label: 'Brake & respond', effect: 'Stay back and counter-punch. Strong against a late dive.' },
  accelerate: { label: 'Accelerate away', effect: 'Pull away. Strong against a lunge, weak in corners.' },
  counter: { label: 'Counter (20 energy)', effect: 'Spend energy for a stronger reply to anything.' },
}

const mix = (s: Stats, w: Partial<Stats>) => { let v = 0, t = 0; for (const k in w) { v += (s as unknown as Record<string, number>)[k] * (w as Record<string, number>)[k]; t += (w as Record<string, number>)[k] } return v / t }
const ATT: Record<Approach, (s: Stats) => number> = {
  lunge: s => mix(s, { accel: 0.7, topSpeed: 0.3 }),
  dive: s => mix(s, { braking: 0.7, grip: 0.3 }),
  line: s => mix(s, { handling: 0.6, grip: 0.4 }),
}
const DEF: Record<Defense, (s: Stats) => number> = {
  defend: s => mix(s, { handling: 0.5, grip: 0.5 }),
  hold: s => mix(s, { handling: 1, grip: 1, braking: 1, accel: 1, topSpeed: 1 }),
  brake: s => mix(s, { braking: 0.7, grip: 0.3 }),
  accelerate: s => mix(s, { accel: 0.7, topSpeed: 0.3 }),
  counter: s => mix(s, { accel: 1, handling: 1 }),
}
/** Matchup bonus for the attacker (negative = defender's answer is strong). Each approach has one clear counter. */
const MATCH: Record<Approach, Record<Defense, number>> = {
  lunge: { defend: 3, hold: 8, brake: 6, accelerate: -3, counter: 0 },
  dive: { defend: 5, hold: 8, brake: -3, accelerate: 3, counter: 0 },
  line: { defend: -3, hold: 8, brake: 5, accelerate: 3, counter: 0 },
}

export const contextApproach = (seg: SegType): Approach => (seg === 'straight' || seg === 'climb' ? 'lunge' : seg === 'brake' ? 'dive' : 'line')
export const contextHint = (seg: SegType): string =>
  seg === 'straight' || seg === 'climb' ? 'on a straight' : seg === 'brake' ? 'in a braking zone' : 'through a corner'

/** Default approach for any car that does not choose (bots and timed-out prompts alike). */
export function pickAutoApproach(rng: Rng, seg: SegType): Approach {
  return rng.next() < 0.75 ? contextApproach(seg) : APPROACHES[rng.int(3)]
}
/** Default reply for any car that does not choose. Same distribution for bots and a passive player. */
export function pickAutoDefense(rng: Rng, energy: number): Defense {
  const w: [Defense, number][] = [['defend', 0.3], ['hold', 0.15], ['brake', 0.2], ['accelerate', 0.2], ['counter', energy >= COUNTER_COST ? 0.15 : 0]]
  const tot = w.reduce((a, [, x]) => a + x, 0); let r = rng.next() * tot
  for (const [d, x] of w) { if ((r -= x) < 0) return d }
  return 'defend'
}

export interface EncounterResult { outcome: 'attacker' | 'defender' | 'standoff'; score: number; defense: Defense; counterPaid: boolean }

export function resolveEncounter(att: Stats, approach: Approach, def: Stats, defense: Defense, defEnergy: number, seg: SegType, rng: Rng): EncounterResult {
  let d = defense, paid = false
  if (d === 'counter') { if (defEnergy >= COUNTER_COST) paid = true; else d = 'hold' }
  const noise = (rng.next() + rng.next() + rng.next() - 1.5) * 10
  const score = (ATT[approach](att) - DEF[d](def)) * 0.25 + MATCH[approach][d] + (approach === contextApproach(seg) ? 3 : 0) - 3.5 + noise
  const outcome = score > 3 ? 'attacker' : score < -3 ? 'defender' : 'standoff'
  return { outcome, score, defense: d, counterPaid: paid }
}
