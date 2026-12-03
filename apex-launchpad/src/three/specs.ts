// Per-family body specs. These are the hand-authored shape data for the four starter cars.
// Every family has its OWN stations (nose, hood, cabin, tail), wheelbase, width, ride height and light signature.
// The same data drives the 3D meshes and the 2D silhouette icons, so they cannot drift apart.
import type { BodyFamily } from '../data/cars'

/** hull station: z (rear -> front), half width w, bottom half width wb, bottom y0, widest-point y ym, top y1 */
export type HullSt = [z: number, w: number, wb: number, y0: number, ym: number, y1: number]
/** cabin roof station: z, roof height, roof half-width */
export type RoofSt = [z: number, y: number, hw: number]
export interface FamilySpec {
  name: string; length: number; wheelbase: number; wheelR: number; wheelW: number; trackHW: number
  hull: HullSt[]; roof: RoofSt[] | null; chamfer: number
  open?: { z0: number; z1: number; floor: number } // roadster cockpit
  spoiler: { z: number; y: number; w: number; stock: string }
  kit: { frontZ: number; rearZ: number; hw: number; y0: number }
}
export const SPECS: Record<BodyFamily, FamilySpec> = {
  // Compact sports coupe: low wedge, long hood, steeply raked screen, fastback to a short tail.
  coupe: {
    name: 'Halo GT-C', length: 4.4, wheelbase: 2.62, wheelR: 0.36, wheelW: 0.26, trackHW: 0.93, chamfer: 0.9,
    hull: [[-2.2, 0.80, 0.68, 0.2, 0.5, 0.74], [-1.9, 0.92, 0.80, 0.18, 0.52, 0.80], [-1.2, 0.96, 0.84, 0.16, 0.52, 0.78], [-0.2, 0.97, 0.85, 0.16, 0.5, 0.72],
      [0.8, 0.97, 0.85, 0.16, 0.48, 0.66], [1.5, 0.94, 0.82, 0.16, 0.4, 0.52], [2.0, 0.86, 0.76, 0.2, 0.32, 0.42], [2.2, 0.72, 0.64, 0.24, 0.3, 0.34]],
    roof: [[0.9, 0.68, 0.7], [0.15, 1.1, 0.62], [-0.55, 1.1, 0.62], [-1.3, 0.97, 0.6], [-1.85, 0.82, 0.56]],
    spoiler: { z: -1.95, y: 0.8, w: 0.78, stock: 'wing' }, kit: { frontZ: 2.15, rearZ: -2.15, hw: 0.95, y0: 0.2 },
  },
  // Angular sports hatchback: tall boxy greenhouse, near-vertical tail, short overhangs, faceted creases.
  hatch: {
    name: 'Prism H4', length: 3.8, wheelbase: 2.35, wheelR: 0.33, wheelW: 0.24, trackHW: 0.88, chamfer: 0.78,
    hull: [[-1.9, 0.76, 0.68, 0.24, 0.58, 0.96], [-1.8, 0.9, 0.8, 0.22, 0.58, 0.96], [-1.0, 0.92, 0.82, 0.2, 0.55, 0.82], [0.2, 0.92, 0.82, 0.2, 0.52, 0.8],
      [0.95, 0.92, 0.82, 0.2, 0.5, 0.76], [1.4, 0.9, 0.8, 0.2, 0.44, 0.62], [1.8, 0.82, 0.72, 0.24, 0.36, 0.5], [1.9, 0.72, 0.64, 0.26, 0.34, 0.44]],
    roof: [[1.05, 0.8, 0.72], [0.35, 1.2, 0.66], [-1.5, 1.2, 0.66], [-1.87, 1.04, 0.64]],
    spoiler: { z: -1.85, y: 1.1, w: 0.66, stock: 'lip' }, kit: { frontZ: 1.85, rearZ: -1.85, hw: 0.9, y0: 0.22 },
  },
  // Lightweight roadster: open top, shortest and lowest, twin roll hoops, rounded fenders, tiny deck.
  roadster: {
    name: 'Spark R', length: 3.7, wheelbase: 2.2, wheelR: 0.32, wheelW: 0.24, trackHW: 0.86, chamfer: 0.94,
    hull: [[-1.85, 0.72, 0.62, 0.18, 0.4, 0.54], [-1.5, 0.88, 0.78, 0.15, 0.42, 0.62], [-0.9, 0.9, 0.8, 0.14, 0.42, 0.6], [-0.85, 0.9, 0.8, 0.14, 0.4, 0.42],
      [0.5, 0.9, 0.8, 0.14, 0.4, 0.42], [0.7, 0.9, 0.8, 0.14, 0.42, 0.58], [1.2, 0.88, 0.78, 0.14, 0.4, 0.56], [1.7, 0.8, 0.7, 0.18, 0.32, 0.4], [1.85, 0.66, 0.58, 0.2, 0.27, 0.32]],
    roof: [[0.72, 0.62, 0.62], [0.5, 0.86, 0.56]], // slim windscreen only
    open: { z0: -0.85, z1: 0.5, floor: 0.4 },
    spoiler: { z: -1.55, y: 0.64, w: 0.7, stock: 'none' }, kit: { frontZ: 1.8, rearZ: -1.8, hw: 0.88, y0: 0.17 },
  },
  // Rally-inspired compact: boxy and upright, high ride height, flared arches, roof scoop, light bar, tall wing.
  rally: {
    name: 'Ridge RX', length: 3.9, wheelbase: 2.38, wheelR: 0.4, wheelW: 0.3, trackHW: 0.98, chamfer: 0.8,
    hull: [[-1.95, 0.9, 0.78, 0.36, 0.62, 0.94], [-1.5, 1.0, 0.88, 0.34, 0.62, 0.94], [-0.5, 1.0, 0.88, 0.34, 0.6, 0.88], [0.7, 1.0, 0.88, 0.34, 0.58, 0.84],
      [1.3, 0.98, 0.86, 0.36, 0.52, 0.74], [1.85, 0.9, 0.8, 0.4, 0.5, 0.62], [1.95, 0.84, 0.74, 0.42, 0.48, 0.56]],
    roof: [[0.85, 0.86, 0.74], [0.4, 1.52, 0.74], [-1.5, 1.52, 0.74], [-1.9, 1.44, 0.72]],
    spoiler: { z: -1.9, y: 1.5, w: 0.9, stock: 'tall' }, kit: { frontZ: 1.9, rearZ: -1.9, hw: 0.98, y0: 0.4 },
  },
}
export const interp = (pts: number[][], z: number, col: number): number => {
  if (z <= pts[0][0]) return pts[0][col]
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]
    if (z >= a[0] && z <= b[0]) { const t = b[0] === a[0] ? 0 : (z - a[0]) / (b[0] - a[0]); return a[col] + (b[col] - a[col]) * t }
  }
  return pts[pts.length - 1][col]
}
/** Top line of the side silhouette at z (max of hull top and roof). Used by 2D icons and the silhouette test. */
export function topAt(f: BodyFamily, z: number): number {
  const s = SPECS[f]; let y = interp(s.hull, z, 5)
  if (s.open && z > s.open.z0 && z < s.open.z1) y = s.open.floor
  if (s.roof && z >= s.roof[0][0] === false) { /* below range */ }
  if (s.roof) {
    const lo = Math.min(...s.roof.map(r => r[0])), hi = Math.max(...s.roof.map(r => r[0]))
    if (z >= lo && z <= hi) y = Math.max(y, interp(s.roof.slice().sort((a, b) => a[0] - b[0]), z, 1))
  }
  return y
}
export const bottomAt = (f: BodyFamily, z: number) => interp(SPECS[f].hull, z, 3)
