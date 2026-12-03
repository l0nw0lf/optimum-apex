import { CARS } from '../data/cars'
import { TRACKS } from '../data/tracks'
import { Race, type Entrant } from '../game/sim'
import { makeRng } from '../game/rng'
const st = CARS.filter(c => c.isStarter)
for (const me of st) {
  let sum = 0, n = 0, worst = 0
  for (const t of TRACKS) for (let i = 0; i < 100; i++) {
    const rng = makeRng(i * 31 + 5); const field: Entrant[] = []
    for (let k = 0; k < 25; k++) { const c = k === 0 ? me : st[rng.int(4)]; field.push({ id: 'e' + k, name: 'e' + k, carName: c.name, family: c.family, stats: c.base, rating: 250, paint: '#fff', skill: k === 0 ? 0 : (rng.next() - 0.5) * 0.02, isPlayer: k === 0 }) }
    const r = new Race(field, { seed: 900 + i, track: t, catchUp: true }); r.runToEnd()
    const pos = r.finishOrder.findIndex(c => c.e.isPlayer) + 1; sum += pos; n++; if (pos === 25) worst++
  }
  console.log(me.name.padEnd(10), 'mean pos', (sum / n).toFixed(2), '(fair 13.0)  last-place rate', (worst / n * 100).toFixed(1) + '% (fair 4%)')
}
