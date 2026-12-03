import type { StatKey } from './cars'
export interface UpgradeCat { id: string; name: string; desc: string; gains: Partial<Record<StatKey, number>>; costs: number[] }
// +2 per tier on the affected stat(s); Aero splits +1/+1. Max +10 per stat.
export const UPGRADES: UpgradeCat[] = [
  { id: 'engine', name: 'Engine', desc: 'Power for straights and launch', gains: { topSpeed: 1, accel: 1 }, costs: [300, 700, 1400, 2600, 4500] },
  { id: 'tires', name: 'Tires', desc: 'More grip through corners', gains: { grip: 2 }, costs: [300, 700, 1400, 2600, 4500] },
  { id: 'suspension', name: 'Suspension', desc: 'Sharper handling', gains: { handling: 2 }, costs: [300, 700, 1400, 2600, 4500] },
  { id: 'brakes', name: 'Brakes', desc: 'Later braking into corners', gains: { braking: 2 }, costs: [250, 600, 1200, 2200, 3800] },
  { id: 'aero', name: 'Aero', desc: 'Stability and top speed', gains: { topSpeed: 1, grip: 1 }, costs: [350, 800, 1600, 3000, 5000] },
  { id: 'reliability', name: 'Reliability', desc: 'Energy and fewer slowdowns', gains: { reliability: 2 }, costs: [250, 600, 1200, 2200, 3800] },
]
// Engine and Aero give +1 per stat per tier so combined caps stay near +10 per stat.
export const TIER_MULT = 1
