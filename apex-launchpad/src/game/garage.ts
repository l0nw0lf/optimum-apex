import { CARS, STAT_KEYS, rating, carById, type Stats, type CarModel } from '../data/cars'
import { UPGRADES } from '../data/upgrades'
import type { Entrant } from './sim'

export interface Cosmetics {
  paint: string; accent: string; finish: 'gloss' | 'matte' | 'metallic'
  wheel: string; rim: string; spoiler: string; decal: string; livery: string; kit: string; conversion: string
}
export interface OwnedCar { id: string; modelId: string; upgrades: Record<string, number>; cosmetics: Cosmetics; loadouts: Cosmetics[] }

export const defaultCosmetics = (): Cosmetics => ({
  paint: '#d9d4ec', accent: '#2b2f4a', finish: 'matte', wheel: 'stock', rim: '#1d1f30', spoiler: 'stock', decal: 'none', livery: 'none', kit: 'stock', conversion: 'none',
})

/** Derived stats = base + upgrade gains. Pure; used by garage, lobby, matchmaking and sim. */
export function derivedStats(c: OwnedCar): Stats {
  const m = carById(c.modelId)
  const s: Stats = { ...m.base }
  for (const u of UPGRADES) {
    const tier = c.upgrades[u.id] ?? 0
    for (const k of STAT_KEYS) s[k] += (u.gains[k] ?? 0) * tier
  }
  return s
}
export const carRating = (c: OwnedCar) => rating(derivedStats(c))
export const ratingBand = (r: number) => (r < 270 ? '250-269' : r < 290 ? '270-289' : '290-310')

export function newOwnedCar(modelId: string): OwnedCar {
  return { id: `${modelId}-${Math.random().toString(36).slice(2, 8)}`, modelId, upgrades: {}, cosmetics: defaultCosmetics(), loadouts: [] }
}
export function toEntrant(c: OwnedCar, name: string, id: string, skill = 0, isPlayer = false): Entrant {
  const m: CarModel = carById(c.modelId); const s = derivedStats(c)
  return { id, name, carName: m.name, family: m.family, stats: s, rating: rating(s), paint: c.cosmetics.paint, skill, isPlayer }
}
export { CARS }
