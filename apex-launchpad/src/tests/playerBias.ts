// Does a player who never taps anything (auto choices) finish around the field average vs identical bots?
import { CARS } from '../data/cars'
import { TRACKS } from '../data/tracks'
import { Race, type Entrant } from '../game/sim'
const st = CARS.filter(c => c.isStarter)
let sum = 0, n = 0
for (const t of TRACKS) for (let i = 0; i < 150; i++) {
  const field: Entrant[] = []
  for (let k = 0; k < 25; k++) { const c = st[k % 4]; field.push({ id: 'e' + k, name: 'e' + k, carName: c.name, family: c.family, stats: c.base, rating: 250, paint: '#fff', skill: 0, isPlayer: k === 0 }) }
  const r = new Race(field, { seed: 777 + i, track: t }); r.runToEnd()
  sum += r.finishOrder.findIndex(c => c.e.isPlayer) + 1; n++
}
console.log('mean finishing position of the passive player (fair = 13.0):', (sum / n).toFixed(2))
