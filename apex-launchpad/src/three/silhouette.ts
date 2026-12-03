// 2D side silhouettes derived from the same body specs that build the 3D meshes (so they cannot drift).
import { SPECS, interp, topAt } from './specs'
import type { BodyFamily } from '../data/cars'

/** Occupancy grid of the flat side silhouette at `ppm` pixels per metre (shared scale across cars). */
export function silhouetteGrid(f: BodyFamily, ppm: number, w: number, h: number): boolean[][] {
  const s = SPECS[f]; const g: boolean[][] = Array.from({ length: h }, () => Array(w).fill(false))
  for (let px = 0; px < w; px++) {
    const z = (px - w / 2) / ppm
    if (Math.abs(z) > s.length / 2) continue
    const top = topAt(f, z), bot = interp(s.hull as unknown as number[][], z, 3)
    for (let py = 0; py < h; py++) { const y = (h - 1 - py) / ppm; if (y >= bot && y <= top) g[py][px] = true }
    for (const wz of [s.wheelbase / 2, -s.wheelbase / 2]) {
      const dz = z - wz
      if (Math.abs(dz) <= s.wheelR) { const dy = Math.sqrt(s.wheelR ** 2 - dz ** 2); for (let py = 0; py < h; py++) { const y = (h - 1 - py) / ppm; if (Math.abs(y - s.wheelR) <= dy) g[py][px] = true } }
    }
  }
  return g
}
export function iou(a: boolean[][], b: boolean[][]) {
  let i = 0, u = 0
  for (let y = 0; y < a.length; y++) for (let x = 0; x < a[0].length; x++) { const p = a[y][x], q = b[y][x]; if (p && q) i++; if (p || q) u++ }
  return u ? i / u : 1
}
/** SVG path (side view) for small leaderboard / lobby icons. viewBox is `0 0 100 40`. */
export function silhouettePath(f: BodyFamily): string {
  const s = SPECS[f]; const sc = 90 / s.length; const ox = 5, base = 37
  const X = (z: number) => ox + (z + s.length / 2) * sc, Y = (y: number) => base - y * sc
  const pts: string[] = []; const N = 40
  for (let i = 0; i <= N; i++) { const z = -s.length / 2 + (s.length * i) / N; pts.push(`${X(z).toFixed(1)},${Y(topAt(f, z)).toFixed(1)}`) }
  for (let i = N; i >= 0; i--) { const z = -s.length / 2 + (s.length * i) / N; pts.push(`${X(z).toFixed(1)},${Y(interp(s.hull as unknown as number[][], z, 3)).toFixed(1)}`) }
  let d = 'M' + pts.join('L') + 'Z'
  for (const wz of [s.wheelbase / 2, -s.wheelbase / 2]) { const cx = X(wz), cy = Y(s.wheelR), r = s.wheelR * sc; d += `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z` }
  return d
}
