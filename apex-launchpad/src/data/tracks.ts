import type { StatKey } from './cars'
export type SegType = 'straight' | 'slow' | 'fast' | 'brake' | 'rough' | 'climb'
export interface Track {
  id: string; name: string; theme: string; price: number; unlockLevel: number
  laps: number; lengthKm: number; difficulty: 1 | 2 | 3; traits: string; favors: StatKey[]
  colors: { sky: string; ground: string; road: string; accent: string }
  segments: { t: SegType; len: number }[] // len in meters
}
const rep = <T,>(a: T[], n: number) => Array.from({ length: n }, () => a).flat()
/** Original segment lengths are authored small; LAP_SCALE stretches every lap so a clean lap lasts roughly 2 to 3 minutes. */
export const LAP_SCALE = 3.3
const RAW: Track[] = [
  { id: 'city', name: 'Neon Downtown', theme: 'City circuit', price: 0, unlockLevel: 1, laps: 3, lengthKm: 2.4, difficulty: 2,
    traits: 'Tight corners and short straights. Rewards agility.', favors: ['handling', 'accel'],
    colors: { sky: '#2a2f63', ground: '#20233f', road: '#3b3f66', accent: '#ff8a3d' },
    segments: [{ t: 'straight', len: 300 }, { t: 'slow', len: 160 }, { t: 'brake', len: 120 }, { t: 'fast', len: 220 }, { t: 'slow', len: 180 }, { t: 'straight', len: 260 }, { t: 'brake', len: 140 }, { t: 'slow', len: 200 }, { t: 'fast', len: 240 }, { t: 'slow', len: 180 }, { t: 'straight', len: 200 }, { t: 'brake', len: 100 }, { t: 'slow', len: 100 }] },
  { id: 'coast', name: 'Sunset Coast', theme: 'Coastal route', price: 1500, unlockLevel: 1, laps: 3, lengthKm: 3.2, difficulty: 1,
    traits: 'Long straights and sweeping curves. Rewards top speed.', favors: ['topSpeed', 'accel'],
    colors: { sky: '#ff9f6b', ground: '#2f6f8f', road: '#434861', accent: '#ffd34d' },
    segments: [{ t: 'straight', len: 620 }, { t: 'fast', len: 260 }, { t: 'brake', len: 120 }, { t: 'slow', len: 180 }, { t: 'straight', len: 560 }, { t: 'fast', len: 300 }, { t: 'straight', len: 420 }, { t: 'brake', len: 140 }, { t: 'slow', len: 160 }, { t: 'fast', len: 440 }] },
  { id: 'ridge', name: 'Pine Ridge', theme: 'Mountain and forest', price: 3000, unlockLevel: 2, laps: 3, lengthKm: 2.8, difficulty: 3,
    traits: 'Low grip, climbs and rough patches. Rewards grip and braking.', favors: ['grip', 'braking'],
    colors: { sky: '#506a5c', ground: '#1f3a2b', road: '#4a4a52', accent: '#9be564' },
    segments: [{ t: 'climb', len: 280 }, { t: 'rough', len: 240 }, { t: 'slow', len: 160 }, { t: 'brake', len: 130 }, { t: 'rough', len: 220 }, { t: 'fast', len: 200 }, { t: 'climb', len: 260 }, { t: 'brake', len: 150 }, { t: 'slow', len: 180 }, { t: 'rough', len: 260 }, { t: 'straight', len: 300 }, { t: 'slow', len: 140 }, { t: 'fast', len: 280 }] },
  { id: 'optimum', name: 'Optimum Circuit', theme: 'Signature circuit', price: 1800, unlockLevel: 1, laps: 3, lengthKm: 8.7, difficulty: 2,
    traits: 'A single loop shaped like the Optimum mark: two lobes joined at a pinched waist, with light trails flowing along the track. Balanced and fair for every car.', favors: ['handling', 'braking'],
    colors: { sky: '#0c1020', ground: '#10141f', road: '#2b303c', accent: '#c9ced6' },
    segments: [{ t: 'straight', len: 330 }, { t: 'brake', len: 110 }, { t: 'slow', len: 200 }, { t: 'fast', len: 260 }, { t: 'slow', len: 150 }, { t: 'straight', len: 270 }, { t: 'brake', len: 120 }, { t: 'slow', len: 200 }, { t: 'fast', len: 280 }, { t: 'slow', len: 160 }, { t: 'brake', len: 100 }, { t: 'fast', len: 230 }, { t: 'straight', len: 220 }] },
  { id: 'dunes', name: 'Dune Flats', theme: 'Desert speedway', price: 2200, unlockLevel: 2, laps: 3, lengthKm: 8.8, difficulty: 2,
    traits: 'Long desert straights, fast sweepers and loose sand. Rewards top speed and grip.', favors: ['topSpeed', 'grip'],
    colors: { sky: '#f2c27b', ground: '#c99a5b', road: '#4a4640', accent: '#ff8a3d' },
    segments: [{ t: 'straight', len: 420 }, { t: 'fast', len: 220 }, { t: 'rough', len: 160 }, { t: 'slow', len: 130 }, { t: 'brake', len: 100 }, { t: 'straight', len: 380 }, { t: 'rough', len: 150 }, { t: 'fast', len: 260 }, { t: 'brake', len: 90 }, { t: 'slow', len: 130 }, { t: 'rough', len: 130 }, { t: 'straight', len: 300 }, { t: 'fast', len: 200 }] },

]
export const TRACKS: Track[] = RAW.map(t => {
  const segments = t.segments.map(sg => ({ ...sg, len: Math.round(sg.len * LAP_SCALE) }))
  return { ...t, segments, lengthKm: Math.round(segments.reduce((a, b) => a + b.len, 0) / 100) / 10 }
})
export const trackById = (id: string) => TRACKS.find(t => t.id === id)!
void rep
