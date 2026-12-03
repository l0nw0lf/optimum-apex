import { CARS, STAT_KEYS, sumStats, rating, STARTER_BUDGET } from '../data/cars'
import { TRACKS } from '../data/tracks'
import { Race, RULES, cleanLapEstimate, type Entrant, type LoggedAction } from '../game/sim'
import { resolveEncounter, pickAutoApproach, pickAutoDefense, APPROACHES, DEFENSES, type Approach, type Defense } from '../game/encounter'
import { makeRng } from '../game/rng'
import { newOwnedCar, derivedStats, carRating, defaultCosmetics } from '../game/garage'
import { UPGRADES } from '../data/upgrades'

import { silhouetteGrid, iou } from '../three/silhouette'
import { SPECS } from '../three/specs'
let fails = 0
const ok = (c: boolean, msg: string) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++ }

// (a) starters: equal budget and rating, bounds 30..44
const starters = CARS.filter(c => c.isStarter)
ok(starters.length === 4, 'four starter cars')
for (const c of starters) {
  ok(sumStats(c.base) === STARTER_BUDGET, `${c.name} totals ${STARTER_BUDGET}`)
  ok(rating(c.base) === 250, `${c.name} Car Rating 250`)
  ok(STAT_KEYS.every(k => c.base[k] >= 30 && c.base[k] <= 44), `${c.name} stats within 30..44`)
}
ok(new Set(starters.map(c => c.family)).size === 4, 'four distinct body families')

// silhouette distinctness: flat side silhouettes at 128px-wide scale, common metres->pixels scale
{
  const fams = ['coupe', 'hatch', 'roadster', 'rally'] as const
  const ppm = 128 / 4.6, W = 128, H = 64
  const grids = fams.map(f => silhouetteGrid(f, ppm, W, H))
  let worst = 0
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const v = iou(grids[i], grids[j]); worst = Math.max(worst, v); console.log(`  silhouette IoU ${fams[i]} vs ${fams[j]}: ${v.toFixed(2)}`) }
  ok(worst < 0.8, `starter side silhouettes are pairwise distinct (worst IoU ${worst.toFixed(2)} < 0.80)`)
  const heights = fams.map(f => Math.max(...Array.from({ length: 40 }, (_, i) => { const z = -SPECS[f].length / 2 + SPECS[f].length * i / 39; return Math.max(0, grids[fams.indexOf(f)].findIndex(r => r[Math.round(W / 2 + z * ppm)]) ) })))
  void heights
  const lens = fams.map(f => SPECS[f].length), wbs = fams.map(f => SPECS[f].wheelbase)
  ok(new Set(lens).size === 4 && new Set(wbs).size === 4, 'four different body lengths and four different wheelbases')
}
// upgrade cap
const maxed = newOwnedCar('halo'); for (const u of UPGRADES) maxed.upgrades[u.id] = 5
ok(carRating(maxed) <= 310, `max upgraded rating ${carRating(maxed)} <= 310`)
// cosmetics never change stats
const a = newOwnedCar('prism'); const before = JSON.stringify(derivedStats(a))
a.cosmetics = { ...defaultCosmetics(), paint: '#ff0000', spoiler: 'wing', kit: 'sport', decal: 'stripe' }
ok(JSON.stringify(derivedStats(a)) === before, 'cosmetics do not change stats')

// determinism
const mk = (seed: number): Entrant[] => starters.map((c, i) => ({ id: c.id + i, name: c.name, carName: c.name, family: c.family, stats: c.base, rating: 250, paint: '#fff', skill: 0 }))
const r1 = new Race(mk(7), { seed: 7, track: TRACKS[0] }).runToEnd().map(c => c.e.id).join()
const r2 = new Race(mk(7), { seed: 7, track: TRACKS[0] }).runToEnd().map(c => c.e.id).join()
ok(r1 === r2, 'same seed -> same result')

// completion
for (const t of TRACKS) { const r = new Race(mk(3), { seed: 3, track: t }); r.runToEnd(); ok(r.phase === 'finished' && r.finishOrder.length === 4, `${t.name} always finishes`) }


// ---------------------------------------------------------------- Optimum sim rules
const ent = (i: number, id: string, isPlayer = false): Entrant => { const c = starters[i % 4]; return { id, name: id, carName: c.name, family: c.family, stats: c.base, rating: 250, paint: '#fff', skill: 0, isPlayer } }
const field = (n: number, humanIdx = -1) => Array.from({ length: n }, (_, k) => ent(k, 'c' + k, k === humanIdx))

// lap duration: 2 to 3 minutes per lap (per lap, not per race)
for (const t of TRACKS) {
  const laps = starters.map(c => { const r = new Race([ent(starters.indexOf(c), 'a')], { seed: 3, track: t }); r.form0(); r.runToEnd(); return r.cars[0].tel.laps[0] })
  ok(laps.every(l => l >= 120 && l <= 180), `${t.name}: clean lap 2-3 minutes (${laps.map(l => l.toFixed(0)).join('/')} s)`)
  ok(Math.abs(cleanLapEstimate(t, starters[0].base) - laps[0]) < 15, `${t.name}: qualifying estimate matches a real lap`)
}

// staggered grid + qualifying
{
  const r = new Race(field(25), { seed: 11, track: TRACKS[0] })
  const ds = r.cars.map(c => c.dist); ok(new Set(ds).size === 25 && Math.max(...ds) === 0, 'grid: 25 distinct staggered slots, pole on the line')
  const q = r.gridOrder.map(c => r.qualiTimes[c.e.id]); ok(q.every((x, i) => i === 0 || x >= q[i - 1]), 'grid: order follows qualifying times')
  ok(r.gridOrder.every((c, i) => c.grid === i + 1), 'grid: every car knows its grid position')
  const forced = new Race(field(6), { seed: 11, track: TRACKS[0], grid: ['c5', 'c4'] }); ok(forced.gridOrder[0].e.id === 'c5' && forced.gridOrder[1].e.id === 'c4', 'grid: an explicit qualifying order is honoured')
  const lights: number[] = []; const lr = new Race(field(4), { seed: 1, track: TRACKS[0] }); while (lr.phase === 'countdown') { lr.step(); if (lr.phase === 'countdown') lights.push(lr.lights) }
  ok(Math.max(...lights) === 5 && lights.every((x, i) => i === 0 || x >= lights[i - 1]) && lr.lights === 0, 'start lights light up one by one to five, then go out')
}

// boost: energy, cooldown, no indefinite boosting, timing matters
{
  const r = new Race(field(8, 0), { seed: 21, track: TRACKS[1] }); while (r.phase !== 'racing') r.step()
  const me = r.car('c0')!; ok(r.act({ k: 'boost' }), 'boost fires with full energy')
  ok(!r.act({ k: 'boost' }), 'cannot boost again while boosting / on cooldown')
  ok(me.energy <= 100 - RULES.boost.cost + 1, 'boost costs energy')
  const r2 = new Race(field(8, 0), { seed: 22, track: TRACKS[1] }); while (r2.phase !== 'racing') r2.step(); r2.car('c0')!.energy = 10
  ok(!r2.act({ k: 'boost' }), 'cannot boost without enough energy')
  // spam boost every step for a whole race: bounded by cooldown + energy
  const r3 = new Race(field(8, 0), { seed: 23, track: TRACKS[1] }); let n = 0; let minE = 100
  while (r3.phase !== 'finished') { if (r3.act({ k: 'boost' })) n++; r3.step(); minE = Math.min(minE, r3.car('c0')!.energy) }
  const t3 = r3.car('c0')!.finishT; ok(n <= Math.ceil(t3 / RULES.boost.cooldown) + 1 && minE >= 0, `boost spam is bounded (${n} boosts in ${t3.toFixed(0)} s, energy never below 0)`)
  // the same boost is worth more on a straight than in a slow corner
  const gain = (seg: string) => { let best = 0; for (let s = 1; s <= 6; s++) { const a = new Race([ent(0, 'x')], { seed: s, track: TRACKS[0] }), b = new Race([ent(0, 'x', true)], { seed: s, track: TRACKS[0] }); a.form0(); b.form0()
    for (const r of [a, b]) while (r.phase !== 'racing') r.step()
    let t0 = -1; while (a.phase !== 'finished') { if (t0 < 0 && a.segAt(a.cars[0].dist) === seg && a.time > 5) { t0 = a.time; break } a.step(); b.step() }
    b.act({ k: 'boost' }); const d0 = a.cars[0].dist; while (a.time < t0 + 5) { a.step(); b.step() }
    best += b.cars[0].dist - a.cars[0].dist; void d0 } return best }
  ok(gain('fast') > gain('slow') + 20 && gain('fast') > gain('brake') + 20, 'timing matters: boosting on a fast section gains far more distance than in a slow corner or braking zone')
}

// racing encounters: cooldown, immunity, cap, both choices matter, nothing dominant
{
  const r = new Race(field(10, 5), { seed: 31, track: TRACKS[0] }); let manual = 0, refused = 0
  while (r.phase !== 'finished') { for (const a of APPROACHES) { if (r.act({ k: 'challenge', approach: a })) manual++; else refused++ } r.step() }
  ok(manual <= RULES.challenge.maxPerRace + 3, `challenge spam is capped (${manual} manual challenges accepted)`) // +3: prompt-triggered auto challenges share the cap, so this is an upper bound check
  const e = r.cars.find(c => c.e.id === 'c5')!; ok(e.chalCount <= RULES.challenge.maxPerRace, `per-race cap respected (${e.chalCount} <= ${RULES.challenge.maxPerRace})`)
  const rng = makeRng(77); const S = starters[0].base
  const win = (a: Approach, d: Defense, seg: 'straight' | 'brake' | 'slow') => { let w = 0; const M = 3000; for (let i = 0; i < M; i++) if (resolveEncounter(S, a, S, d, 100, seg, rng).outcome === 'attacker') w++; return w / M }
  const need: Record<Approach, Defense> = { lunge: 'accelerate', dive: 'brake', line: 'defend' }
  ok(APPROACHES.every(a => DEFENSES.every(d => d === need[a] || win(a, need[a], 'straight') <= win(a, d, 'straight') + 0.02)), 'each approach has a clear best reply (both choices matter)')
  ok(DEFENSES.every(d => { const m = APPROACHES.reduce((x, a) => x + win(a, d, 'brake'), 0) / 3; return m > 0.1 && m < 0.75 }), 'no defender option is useless or unbeatable on average')
  ok(APPROACHES.every(a => { const m = DEFENSES.reduce((x, d) => x + win(a, d, 'slow'), 0) / 5; return m > 0.1 && m < 0.7 }), 'no attacker approach is useless or unbeatable on average')
  let a = 0, d = 0, M = 8000; for (let i = 0; i < M; i++) { const seg = (['straight', 'brake', 'slow'] as const)[i % 3]; const o = resolveEncounter(S, pickAutoApproach(rng, seg), S, pickAutoDefense(rng, 100), 100, seg, rng).outcome; if (o === 'attacker') a++; else if (o === 'defender') d++ }
  ok(a / M > 0.3 && a / M < 0.55 && d / M > 0.15, `default policies: attacker ${(a / M * 100).toFixed(0)}% / defender ${(d / M * 100).toFixed(0)}% (overtakes possible but not guaranteed)`)
  const lowE = resolveEncounter(S, 'lunge', S, 'counter', 5, 'straight', makeRng(1)); ok(!lowE.counterPaid && lowE.defense === 'hold', 'Counter without energy falls back to Hold')
}

// signal: a fast tap earns a bounded edge; ignoring it equals the average bot
{
  const r = new Race(field(6, 0), { seed: 41, track: TRACKS[0] }); while (r.phase !== 'racing') r.step()
  let g = 0; while (!r.signal && g++ < 400) r.step()
  ok(!!r.signal, 'a Signal window opens during the race')
  r.step(); const ok1 = r.act({ k: 'react' }); const me = r.car('c0')!
  ok(ok1 && r.lastSignal['c0']?.tier === 'perfect' && me.edgeMul > 1 && me.edgeMul <= 1.05, 'a fast reaction is rewarded with a small edge (<= +5%)')
  ok(!r.act({ k: 'react' }), 'only one reaction per Signal')
  const early = new Race(field(6, 0), { seed: 41, track: TRACKS[0] }); while (early.phase !== 'racing') early.step(); ok(!early.act({ k: 'react' }), 'tapping with no Signal does nothing (no penalty, no exploit)')
}

// tyres, damage and pit stops
{
  const base = new Race(field(4, 0), { seed: 51, track: TRACKS[0], laps: 3 }); base.form0(); base.runToEnd()
  const pit = new Race(field(4, 0), { seed: 51, track: TRACKS[0], laps: 3 }); pit.form0(); while (pit.phase !== 'racing') pit.step(); pit.act({ k: 'pit' }); pit.runToEnd()
  ok(pit.car('c0')!.tel.pits === 1 && pit.car('c0')!.finishT > base.car('c0')!.finishT + 1.5, 'a needless pit stop costs real time')
  const last = new Race(field(4, 0), { seed: 51, track: TRACKS[0], laps: 1 }); while (last.phase !== 'racing') last.step(); ok(!last.act({ k: 'pit' }), 'no pit stop on the final lap')
  const worn = new Race(field(4), { seed: 52, track: TRACKS[0], laps: 5 }); worn.runToEnd()
  ok(worn.cars.some(c => c.tel.pits > 0), 'in longer races tyres wear enough that cars pit')
  ok(worn.cars.every(c => c.tyre >= 0 && c.tyre <= 100 && c.damage >= 0 && c.damage <= 40), 'tyre and damage values stay in range')
}

// determinism with human input + replay verification (what the server does)
{
  const mkRace = () => new Race(field(12, 3), { seed: 61, track: TRACKS[0], laps: 2 })
  const live = mkRace(); let step = 0
  while (live.phase !== 'finished') { step++
    if (live.phase === 'racing') { if (step % 90 === 0) live.act({ k: 'boost' }); if (live.signal && step % 2 === 0) live.act({ k: 'react' }); if (step % 130 === 0) live.act({ k: 'challenge', approach: 'line' }); if (live.prompt) live.choose(live.prompt.options[0].id) }
    live.step() }
  const log: LoggedAction[] = JSON.parse(JSON.stringify(live.inputs))
  const rep = Race.replay(field(12, 3), { seed: 61, track: TRACKS[0], laps: 2 }, log)
  ok(live.inputs.length > 5, `the run recorded ${live.inputs.length} human actions`)
  ok(rep.finishOrder.map(c => c.e.id).join() === live.finishOrder.map(c => c.e.id).join() && rep.finishOrder.every((c, i) => c.finishT === live.finishOrder[i].finishT), 'replaying the action log reproduces the exact same result')
  const forged = log.slice(1)
  const rep2 = Race.replay(field(12, 3), { seed: 61, track: TRACKS[0], laps: 2 }, forged)
  ok(rep2.finishOrder.some((c, i) => c.finishT !== live.finishOrder[i].finishT) || forged.length === log.length, 'a tampered log produces a different result (detectable)')
  const t = live.telemetry('c3')!; ok(t.laps.length === 2 && t.bestLap > 100 && t.topSpeed > 40 && t.avgSpeed > 30 && t.sectorBest.every(x => x > 20), 'telemetry: laps, best lap, top/avg speed and sectors are recorded')
}

// a player who never touches anything races on equal terms with bots
{
  let sum = 0, n = 0; for (let i = 0; i < 120; i++) { const r = new Race(field(16, i % 16), { seed: 8000 + i, track: TRACKS[i % TRACKS.length] }); r.runToEnd(); sum += r.finishOrder.indexOf(r.car('c' + (i % 16))!) + 1; n++ }
  ok(Math.abs(sum / n - 8.5) < 0.9, `passive player's mean finish is fair (${(sum / n).toFixed(2)} of 16, expect 8.5)`)
}

// fairness: equal-skill field, 4 of each starter (16 cars), N races per track
const N = Number(process.env.N ?? 1200)
const overall: Record<string, number> = {}; let total = 0
for (const t of TRACKS) {
  const wins: Record<string, number> = {}
  for (let i = 0; i < N; i++) {
    const rng = makeRng(1000 + i)
    const field: Entrant[] = []
    for (let k = 0; k < 4; k++) starters.forEach(c => field.push({ id: `${c.id}${k}`, name: c.name, carName: c.name, family: c.family, stats: c.base, rating: 250, paint: '#fff', skill: 0 }))
    const w = new Race(field, { seed: 5000 + i, track: t }).runToEnd()[0].e.carName
    wins[w] = (wins[w] ?? 0) + 1; overall[w] = (overall[w] ?? 0) + 1; total++
  }
  const share = starters.map(c => ((wins[c.name] ?? 0) / N * 100))
  console.log(`  ${t.name}: ` + starters.map((c, i) => `${c.name} ${share[i].toFixed(1)}%`).join(' | '))
  ok(share.every(s => s <= 40), `${t.name}: no starter above 40% (cars have track personalities)`)
}
const os = starters.map(c => (overall[c.name] ?? 0) / total * 100)
console.log('  overall: ' + starters.map((c, i) => `${c.name} ${os[i].toFixed(1)}%`).join(' | '))
ok(os.every(s => s >= 20 && s <= 32), "overall win share within 20%..32%")
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0)
