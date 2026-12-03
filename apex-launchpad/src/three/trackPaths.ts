// Stylised closed centre-lines per track. Control points are [x, elevation, z]; the curve is rescaled so one lap
// equals the simulation's lap length in metres, so what you see moves at the simulated speed.
import { peanutPoints } from '../game/logo'
// The Optimum Circuit IS the logo outline (a non-crossing ring with two lobes and a pinched waist), starting at the bottom waist.
const opt = (() => { const p = peanutPoints(32, 300); const k = Math.round(p.length * 0.75); return [...p.slice(k), ...p.slice(0, k)].map(([x, z]) => [x, 0, z] as [number, number, number]) })()
export const PATHS: Record<string, [number, number, number][]> = {
  city: [[0, 0, 0], [180, 0, -10], [250, 0, 40], [250, 0, 130], [190, 0, 175], [120, 0, 170], [95, 0, 230], [20, 0, 250], [-50, 0, 200], [-55, 0, 120], [-110, 0, 80], [-90, 0, 20], [-40, 0, -20]],
  coast: [[0, 0, 0], [220, 0, -30], [420, 0, 10], [520, 0, 120], [470, 0, 230], [330, 0, 260], [250, 0, 200], [150, 0, 250], [20, 0, 290], [-120, 0, 220], [-140, 0, 100], [-80, 0, 20]],
  ridge: [[0, 0, 0], [120, 8, -20], [230, 22, 30], [280, 35, 130], [220, 30, 215], [110, 18, 200], [60, 28, 290], [-60, 24, 310], [-140, 12, 230], [-120, 4, 120], [-150, 0, 40], [-70, 0, -10]],
  optimum: opt,
  dunes: [[0, 0, 0], [300, 2, -40], [560, 5, 40], [640, 8, 200], [520, 4, 330], [300, 6, 300], [200, 10, 420], [-40, 6, 440], [-200, 3, 320], [-160, 0, 160], [-300, 2, 60], [-180, 0, -60]],
}
