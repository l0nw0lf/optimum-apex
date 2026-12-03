// Field calibration: nudge starter stats (swap 1 point between two stats, staying within +-3 of the design and
// keeping each starter's signature stat) so that in a mixed 16-car field every starter has the same mean finishing
// position on every track. Run: NSEEDS=60 ITER=300 npx tsx src/tests/calibrateField.ts
import { CARS } from '../data/cars'
import { TRACKS } from '../data/tracks'
import { Race, type Entrant } from '../game/sim'
import { makeRng } from '../game/rng'
const st = CARS.filter(c => c.isStarter)
const NS = +(process.env.NSEEDS ?? 60), ITER = +(process.env.ITER ?? 300)
const ent = (i: number, id: string): Entrant => { const c = st[i]; return { id, name: c.name, carName: c.name, family: c.family, stats: c.base, rating: 250, paint: '#fff', skill: 0 } }
function score() {
  let sq = 0, n = 0
  for (const t of TRACKS) {
    const P = [0, 0, 0, 0]
    for (let s = 1; s <= NS; s++) { const r = new Race(Array.from({ length: 16 }, (_, k) => ent(k % 4, 'c' + k)), { seed: +(process.env.SEED0 ?? 5000) + s, track: t }); r.runToEnd(); r.cars.forEach(c => { P[+c.e.id.slice(1) % 4] += r.finishOrder.indexOf(c) + 1 }) }
    for (const p of P) { const d = (p / (NS * 4) - 8.5) / 8.5; sq += d * d; n++ }
  }
  return Math.sqrt(sq / n)
}
const rng = makeRng(7)
const DESIGN = st.map(c => ({ ...c.base })) as any[]
let cur = score(); let best = cur; let bestS = JSON.stringify(st.map(c => c.base))
console.log('start', (cur * 100).toFixed(2) + '%')
for (let it = 0; it < ITER; it++) {
  const T = 0.004 * (1 - it / ITER)
  const di = rng.int(4), c = st[di]; const ks = Object.keys(c.base) as (keyof typeof c.base)[]
  const a = ks[rng.int(6)], b = ks[rng.int(6)]
  if (a === b || c.base[a] <= 30 || c.base[b] >= 44 || c.base[a] - 1 < DESIGN[di][a] - 3 || c.base[b] + 1 > DESIGN[di][b] + 3) continue
  const sig = ks.reduce((m, k) => (c.base[k] > c.base[m] ? k : m), ks[0])
  c.base[a]--; c.base[b]++
  const sig2 = ks.reduce((m, k) => (c.base[k] > c.base[m] ? k : m), ks[0])
  if (sig2 !== sig && c.base[sig2] !== c.base[sig]) { c.base[a]++; c.base[b]--; continue }
  const s2 = score()
  if (s2 < cur || rng.next() < Math.exp((cur - s2) / Math.max(1e-9, T))) { cur = s2; if (s2 < best) { best = s2; bestS = JSON.stringify(st.map(x => x.base)); console.log('STARTERS ' + JSON.stringify(st.map((c, i) => [c.id, JSON.parse(bestS)[i]]))) } } else { c.base[a]++; c.base[b]-- }
  if (it % 10 === 0) console.log(it, 'cur', (cur * 100).toFixed(2) + '%', 'best', (best * 100).toFixed(2) + '%')
}
console.log('BEST', (best * 100).toFixed(2) + '%')
console.log('STARTERS ' + JSON.stringify(st.map((c, i) => [c.id, JSON.parse(bestS)[i]])))
