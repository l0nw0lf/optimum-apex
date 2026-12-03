// Vehicle catalog. Starter stats are tunable constants; src/tests/run.ts enforces the 220-point budget.
// Values were calibrated with src/tests/calibrate.ts (stats within +-3 of the design intent, identity kept).
export type BodyFamily = 'coupe' | 'hatch' | 'roadster' | 'rally'
export type StatKey = 'topSpeed' | 'accel' | 'handling' | 'grip' | 'braking' | 'reliability'
export type Stats = Record<StatKey, number>
export const STAT_KEYS: StatKey[] = ['topSpeed', 'accel', 'handling', 'grip', 'braking', 'reliability']
export const STAT_LABEL: Record<StatKey, string> = {
  topSpeed: 'Top Speed', accel: 'Acceleration', handling: 'Handling', grip: 'Grip', braking: 'Braking', reliability: 'Reliability',
}
export const BASE_RATING = 30
export const STARTER_BUDGET = 220

export interface CarModel {
  id: string; name: string; family: BodyFamily; blurb: string; character: string
  base: Stats; isStarter: boolean; price: number
}
export const CARS: CarModel[] = [
  { id: 'halo', name: 'Halo GT-C', family: 'coupe', isStarter: true, price: 0,
    blurb: 'Compact sports coupe', character: 'Strong on straights, steady and forgiving.',
    base: { topSpeed: 40, accel: 39, handling: 38, grip: 36, braking: 32, reliability: 35 } },
  { id: 'prism', name: 'Prism H4', family: 'hatch', isStarter: true, price: 0,
    blurb: 'Angular sports hatchback', character: 'Quick out of corners, agile in tight sections.',
    base: { topSpeed: 43, accel: 40, handling: 34, grip: 37, braking: 33, reliability: 33 } },
  { id: 'spark', name: 'Spark R', family: 'roadster', isStarter: true, price: 0,
    blurb: 'Lightweight roadster', character: 'Sharpest turn-in, least braking and grip margin.',
    base: { topSpeed: 42, accel: 41, handling: 38, grip: 35, braking: 30, reliability: 34 } },
  { id: 'ridge', name: 'Ridge RX', family: 'rally', isStarter: true, price: 0,
    blurb: 'Rally-inspired compact', character: 'Grips on rough surfaces, gives up top speed.',
    base: { topSpeed: 36, accel: 30, handling: 32, grip: 43, braking: 43, reliability: 36 } },
]
export const carById = (id: string) => CARS.find(c => c.id === id)!
export const sumStats = (s: Stats) => STAT_KEYS.reduce((a, k) => a + s[k], 0)
export const rating = (s: Stats) => sumStats(s) + BASE_RATING
