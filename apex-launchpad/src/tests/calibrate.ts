// Seeded hill-climb over WEIGHTS: minimise worst starter lap-time deviation from the track mean.
// Usage: npx tsx src/tests/calibrate.ts   -> prints a WEIGHTS block to paste into sim.ts
import { CARS } from '../data/cars'
import { TRACKS } from '../data/tracks'
import { Race, WEIGHTS, PHYS } from '../game/sim'
import { makeRng } from '../game/rng'
const st = CARS.filter(c => c.isStarter)
const SEEDS = Array.from({ length: +(process.env.NSEEDS ?? 24) }, (_, i) => i + 1)
const lapOf = (stats: any, t: typeof TRACKS[0]) => { let a = 0; for (const sd of SEEDS) { const r = new Race([{ id: 'a', name: 'x', carName: 'x', family: 'coupe', stats, rating: 250, paint: '#fff', skill: 0 }], { seed: sd, track: t, maxPrompts: 0 }); r.form0(); r.runToEnd(); a += r.finishOrder[0].finishT / r.laps } return a / SEEDS.length }
const lap = (c: typeof st[0], t: typeof TRACKS[0]) => lapOf(c.base, t)
function score() { let worst = 0, sq = 0, n = 0; for (const t of TRACKS) { const ls = st.map(c => lap(c, t)); const m = ls.reduce((a, b) => a + b) / ls.length; for (const l of ls) { const d = Math.abs(l / m - 1); worst = Math.max(worst, d); sq += d * d; n++ } } return worst + 0.5 * Math.sqrt(sq / n) + sensitivityPenalty() }
const worstOnly = () => { let w = 0; for (const t of TRACKS) { const ls = st.map(c => lap(c, t)); const m = ls.reduce((a, b) => a + b) / ls.length; for (const l of ls) w = Math.max(w, Math.abs(l / m - 1)) } return w }

// Stats must matter: a fully upgraded (+10 all) Halo must be >=5% faster on every track.
function sensitivityPenalty() {
  const base = st[0].base; const up: any = {}; for (const k of Object.keys(base)) up[k] = (base as any)[k] + 10
  let p = 0
  for (const t of TRACKS) { const g = 1 - lapOf(up, t) / lapOf(base, t); p += Math.max(0, 0.05 - g) * 3 }
  return p
}
const rng = makeRng(42)
const ORIG = { P: { accBase: 4, accPer: 0.16, decBase: 9, decPer: 0.26 } as any, W: { straight: { base: 62, w: { topSpeed: 0.55, accel: 0.05 } }, slow: { base: 30, w: { handling: 0.35, grip: 0.2 } }, fast: { base: 50, w: { handling: 0.3, grip: 0.3 } }, brake: { base: 34, w: { braking: 0.6 } }, rough: { base: 38, w: { grip: 0.5, handling: 0.12 } }, climb: { base: 40, w: { accel: 0.3, topSpeed: 0.15 } } } as any }
const clampTo = (v: number, o: number, lo = 0.6, hi = 1.5) => Math.min(o * hi, Math.max(o * lo, v))
let best = score(); console.log('start worst dev', (best * 100).toFixed(2) + '%')
const keys: [string, string][] = []
for (const seg of Object.keys(WEIGHTS)) for (const k of Object.keys((WEIGHTS as any)[seg].w)) keys.push([seg, k])
const DESIGN = st.map(c => ({ ...c.base })) as any[]
const pk = Object.keys(PHYS) as (keyof typeof PHYS)[]
const ITER = +(process.env.ITER ?? 3500)
let cur = best
const snap = () => JSON.stringify({ W: WEIGHTS, P: PHYS, S: st.map(c => c.base) })
let bestSnap = snap()
for (let it = 0; it < ITER; it++) {
  const f = it / ITER
  const step = 0.35 * (1 - f) + 0.01
  const T = 0.004 * (1 - f) ** 2
  let undo: () => void
  if (rng.next() < 0.3) {
    const c = st[rng.int(4)]; const ks = Object.keys(c.base) as (keyof typeof c.base)[]
    const a = ks[rng.int(6)], b = ks[rng.int(6)]
    const sig = ks.reduce((m, k) => (c.base[k] > c.base[m] ? k : m), ks[0])
    const di = st.indexOf(c)
    if (a === b || c.base[a] <= 30 || c.base[b] >= 44 || c.base[a] - 1 < DESIGN[di][a] - 3 || c.base[b] + 1 > DESIGN[di][b] + 3) continue
    c.base[a]--; c.base[b]++
    const sig2 = ks.reduce((m, k) => (c.base[k] > c.base[m] ? k : m), ks[0])
    if (sig2 !== sig && !(c.base[sig2] === c.base[sig])) { c.base[a]++; c.base[b]--; continue }
    undo = () => { c.base[a]++; c.base[b]-- }
  } else if (rng.next() < 0.2) {
    const k = pk[rng.int(pk.length)]; const old = PHYS[k]; PHYS[k] = clampTo(old * (1 + (rng.next() - 0.5) * step), ORIG.P[k], 0.7, 1.4); undo = () => { PHYS[k] = old }
  } else if (rng.next() < 0.15) {
    const seg = keys[rng.int(keys.length)][0]; const W = (WEIGHTS as any)[seg]; const old = W.base; W.base = clampTo(old * (1 + (rng.next() - 0.5) * step * 0.4), ORIG.W[seg].base, 0.9, 1.1); undo = () => { W.base = old }
  } else {
    const [seg, k] = keys[rng.int(keys.length)]; const w = (WEIGHTS as any)[seg].w; const old = w[k]; w[k] = clampTo(old * (1 + (rng.next() - 0.5) * step), ORIG.W[seg].w[k]); undo = () => { w[k] = old }
  }
  const s2 = score()
  if (s2 < cur || rng.next() < Math.exp((cur - s2) / Math.max(1e-9, T))) { cur = s2; if (s2 < best) { best = s2; bestSnap = snap() } } else undo()
}
const B = JSON.parse(bestSnap); for (const k of Object.keys(WEIGHTS)) { (WEIGHTS as any)[k].base = B.W[k].base; Object.assign((WEIGHTS as any)[k].w, B.W[k].w) } Object.assign(PHYS, B.P); st.forEach((c, i) => Object.assign(c.base, B.S[i]))
best = worstOnly()
{ const b = st[0].base as any; const up: any = {}; for (const k of Object.keys(b)) up[k] = b[k] + 10; for (const t of TRACKS) console.log('  full upgrade gain', t.name, ((1 - lapOf(up, t) / lapOf(b, t)) * 100).toFixed(1) + '%') }
console.log('end worst dev', (best * 100).toFixed(2) + '%')
for (const t of TRACKS) console.log(t.name.padEnd(15), st.map(c => lap(c, t).toFixed(2)).join('  '))
console.log('STARTERS ' + JSON.stringify(st.map(c => [c.id, c.base])))
console.log('export const PHYS = ' + JSON.stringify(Object.fromEntries(Object.entries(PHYS).map(([k,v])=>[k,+(v as number).toFixed(3)]))))
console.log('export const WEIGHTS = ' + JSON.stringify(Object.fromEntries(Object.entries(WEIGHTS).map(([k, v]: any) => [k, { base: v.base, w: Object.fromEntries(Object.entries(v.w).map(([a, b]: any) => [a, +b.toFixed(3)])) }])), null, 1))
