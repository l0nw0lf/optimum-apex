/**
 * The Optimum mark: ONE closed ring, two rounded lobes joined at a pinched waist, a single hollow centre.
 * It is NOT an infinity symbol: the outline never crosses itself. The same curve is used for the logo, the loading
 * screen, the Optimum Circuit track and the hood decal, so everything stays in proportion.
 *
 * If you have the official artwork, drop it at public/brand/optimum-logo.png (or .svg): the app uses it
 * automatically where an image fits (loader, decal) and keeps this vector as the fallback and for the track.
 */
export const LOGO = { A: 1, B: 1.1, pinch: 0.28 }

/** Closed peanut outline, counter-clockwise, x in [-A, A]. Never self-intersects (y is a smooth function of x per half). */
export function peanutPoints(n = 160, scale = 1, o = LOGO): [number, number][] {
  const pts: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2
    pts.push([o.A * Math.cos(t) * scale, o.B * Math.sin(t) * (o.pinch + (1 - o.pinch) * Math.cos(t) ** 2) * scale])
  }
  return pts
}
export const peanutPath = (n = 160, scale = 100, cx = 0, cy = 0) => peanutPoints(n, scale).map(([x, y], i) => `${i ? 'L' : 'M'}${(x + cx).toFixed(2)} ${(y + cy).toFixed(2)}`).join(' ') + ' Z'
/** Waist height relative to lobe height: < 1 means a visible pinch. */
export const waistRatio = () => {
  const ys = peanutPoints(720).filter(([x]) => x >= 0).map(([x, y]) => [x, Math.abs(y)] as const)
  const waist = Math.max(...ys.filter(([x]) => Math.abs(x) < 0.02).map(([, y]) => y)); const lobe = Math.max(...ys.map(([, y]) => y))
  return waist / lobe
}
/** True if no two non-adjacent edges of the polygon cross (used by tests to prove the shape is not a figure-eight). */
export function selfIntersects(p: [number, number][]) {
  const n = p.length
  const ccw = (a: number[], b: number[], c: number[]) => (c[1] - a[1]) * (b[0] - a[0]) > (b[1] - a[1]) * (c[0] - a[0])
  const cross = (a: number[], b: number[], c: number[], d: number[]) => ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d)
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (cross(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) return true }
  return false
}
