/**
 * Procedural low-poly car builder.
 * Each starter is lofted from ITS OWN body data (src/three/specs.ts) with family-specific details:
 *  coupe: wedge hull, raked screen, fastback, slit lights, full-width tail bar
 *  hatch: tall boxy greenhouse, vertical hatch, hex lights, L-shaped tail lights
 *  roadster: open cockpit, windscreen only, twin roll hoops, round lights
 *  rally: high ride height, flared arches, roof scoop, hood light bar, mud flaps
 * All parts are collected per-material and merged so a car costs ~8 draw calls (25-car grids stay cheap).
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SPECS, interp, type FamilySpec } from './specs'
import type { BodyFamily } from '../data/cars'
import type { Cosmetics } from '../game/garage'
import { peanutPoints } from '../game/logo'

type Key = 'body' | 'trim' | 'glass' | 'light' | 'tail' | 'tire' | 'rim' | 'accent' | 'decal' | 'metal'
type Bucket = Record<Key, THREE.BufferGeometry[]>
const emptyBucket = (): Bucket => ({ body: [], trim: [], glass: [], light: [], tail: [], tire: [], rim: [], accent: [], decal: [], metal: [] })
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const col = (c: string) => new THREE.Color(c)

function finalize(g: THREE.BufferGeometry, color?: THREE.Color): THREE.BufferGeometry {
  let n = g.index ? g.toNonIndexed() : g
  if (!n.getAttribute('normal')) n.computeVertexNormals()
  if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2))
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k)
  if (color && !n.getAttribute('color')) {
    const cnt = n.getAttribute('position').count; const a = new Float32Array(cnt * 3)
    for (let i = 0; i < cnt; i++) { a[i * 3] = color.r; a[i * 3 + 1] = color.g; a[i * 3 + 2] = color.b }
    n.setAttribute('color', new THREE.BufferAttribute(a, 3))
  }
  return n
}
function boxG(w: number, h: number, d: number, p: [number, number, number], r: [number, number, number] = [0, 0, 0]) {
  const g = new THREE.BoxGeometry(w, h, d); g.applyMatrix4(new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), V(1, 1, 1))); return g
}

interface LoftOpts { rings: THREE.Vector3[][]; skip?: number[]; mat: (seg: number, edge: number) => Key; color?: (seg: number, edge: number, v: THREE.Vector3) => THREE.Color; capRear?: Key | null; capFront?: Key | null }
function loft(b: Bucket, o: LoftOpts, baseColor: THREE.Color) {
  const n = o.rings[0].length
  const perKey: Partial<Record<Key, { pos: number[]; col: number[] }>> = {}
  const push = (k: Key, tri: THREE.Vector3[], seg: number, edge: number) => {
    const bucket = (perKey[k] ??= { pos: [], col: [] })
    for (const v of tri) { bucket.pos.push(v.x, v.y, v.z); const c = o.color ? o.color(seg, edge, v) : baseColor; bucket.col.push(c.r, c.g, c.b) }
  }
  for (let i = 0; i < o.rings.length - 1; i++) for (let j = 0; j < n; j++) {
    if (o.skip?.includes(j)) continue
    const a = o.rings[i][j], bb = o.rings[i][(j + 1) % n], c = o.rings[i + 1][(j + 1) % n], d = o.rings[i + 1][j]
    const k = o.mat(i, j); push(k, [a, bb, c], i, j); push(k, [a, c, d], i, j)
  }
  const cap = (ring: THREE.Vector3[], k: Key, flip: boolean, seg: number) => {
    const order = flip ? [...ring].reverse() : ring
    for (let t = 1; t < order.length - 1; t++) push(k, [order[0], order[t], order[t + 1]], seg, -1)
  }
  if (o.capRear) cap(o.rings[0], o.capRear, true, 0)
  if (o.capFront) cap(o.rings[o.rings.length - 1], o.capFront, false, o.rings.length - 2)
  for (const key of Object.keys(perKey) as Key[]) {
    const p = perKey[key]!; const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3))
    g.computeVertexNormals(); b[key].push(finalize(g))
  }
}

// ---------- shared textures / materials ----------
const texCache = new Map<string, THREE.CanvasTexture>()
function canvasTex(key: string, draw: (c: CanvasRenderingContext2D, s: number) => void, size = 128): THREE.CanvasTexture {
  let t = texCache.get(key); if (t) return t
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d')!, size)
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache.set(key, t); return t
}
const numberTex = (accent: string) => canvasTex('n' + accent, (g, s) => {
  g.fillStyle = '#f4f4f8'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.46, 0, 7); g.fill()
  g.fillStyle = accent; g.font = `900 ${s * 0.6}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('07', s / 2, s / 2 + 4)
})
const checkTex = (accent: string) => canvasTex('c' + accent, (g, s) => {
  const n = 8; for (let y = 0; y < 2; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x + y) % 2 ? accent : '#f4f4f8'; g.fillRect(x * s / n, y * s / 2, s / n, s / 2) }
})

/** Optimum mark (non-crossing ring: two lobes, pinched waist, hollow centre) drawn as a silver ring. Uses the official PNG if present. */
let officialLogo: HTMLImageElement | null = null
if (typeof Image !== 'undefined') { const im = new Image(); im.onload = () => { officialLogo = im; for (const [k, t] of texCache) if (k.startsWith('logo')) { texCache.delete(k); t.dispose() } }; im.src = '/brand/optimum-logo.png' }
const logoTex = () => canvasTex('logo' + (officialLogo ? 'png' : 'vec'), (g, s) => {
  g.clearRect(0, 0, s, s)
  if (officialLogo) { const r = officialLogo.width / officialLogo.height; const w = s * 0.94, h = w / r; g.drawImage(officialLogo, (s - w) / 2, (s - h) / 2, w, h); return }
  const pts = peanutPoints(120, s * 0.46); const grd = g.createLinearGradient(0, s * 0.2, s, s * 0.8); grd.addColorStop(0, '#f4f6fa'); grd.addColorStop(0.5, '#a9b0bd'); grd.addColorStop(1, '#eef1f6')
  g.translate(s / 2, s / 2); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.lineJoin = 'round'
  g.strokeStyle = 'rgba(10,12,20,.55)'; g.lineWidth = s * 0.12; g.stroke(); g.strokeStyle = grd; g.lineWidth = s * 0.09; g.stroke()
}, 256)

export interface BuiltCar { group: THREE.Group; dispose: () => void; spec: FamilySpec; wheels: THREE.Group[]; /** wheel radius, for spin = speed / radius */ wheelR: number; tailMat: THREE.MeshStandardMaterial; lightMat: THREE.MeshStandardMaterial }

// ---------- side-surface helper (decals follow the hull side faces) ----------
function sideP(f: FamilySpec, z: number, t: number, sign: number, face: 'upper' | 'lower', off = 0.006) {
  const w = interp(f.hull as unknown as number[][], z, 1), wb = interp(f.hull as unknown as number[][], z, 2), y0 = interp(f.hull as unknown as number[][], z, 3)
  const ym = interp(f.hull as unknown as number[][], z, 4), y1 = interp(f.hull as unknown as number[][], z, 5)
  const ax = face === 'upper' ? w : wb, ay = face === 'upper' ? ym : y0, bx = face === 'upper' ? w * f.chamfer : w, by = face === 'upper' ? y1 : ym
  const x = ax + (bx - ax) * t, y = ay + (by - ay) * t
  const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1
  return V(sign * (x + (dy / l) * off), y - (dx / l) * off, z)
}
function sidePatch(f: FamilySpec, z0: number, z1: number, t0: number, t1: number, sign: number, face: 'upper' | 'lower', segs = 4): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = []
  for (let i = 0; i < segs; i++) {
    const za = z0 + (z1 - z0) * (i / segs), zb = z0 + (z1 - z0) * ((i + 1) / segs)
    const a = sideP(f, za, t0, sign, face), b = sideP(f, zb, t0, sign, face), c = sideP(f, zb, t1, sign, face), d = sideP(f, za, t1, sign, face)
    const ua = i / segs, ub = (i + 1) / segs
    const quad = sign > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]
    const uvq = sign > 0 ? [[ua, 0], [ub, 0], [ub, 1], [ua, 0], [ub, 1], [ua, 1]] : [[ua, 0], [ub, 1], [ub, 0], [ua, 0], [ua, 1], [ub, 1]]
    quad.forEach((v, k) => { pos.push(v.x, v.y, v.z); uv.push(uvq[k][0], uvq[k][1]) })
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g
}
function ribbonTop(f: FamilySpec, fam: BodyFamily, x0: number, x1: number, zA: number, zB: number, skip?: [number, number]): THREE.BufferGeometry {
  const pos: number[] = []; const N = 36
  const top = (z: number) => topAtSpec(f, fam, z) + 0.012
  for (let i = 0; i < N; i++) {
    const za = zA + (zB - zA) * (i / N), zb = zA + (zB - zA) * ((i + 1) / N); const zm = (za + zb) / 2
    if (skip && zm > skip[0] && zm < skip[1]) continue
    const a = V(x0, top(za), za), b = V(x1, top(za), za), c = V(x1, top(zb), zb), d = V(x0, top(zb), zb)
    for (const v of [a, c, b, a, d, c]) pos.push(v.x, v.y, v.z)
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g
}
/** Flat patch lying on the top surface (hood) with UVs, for textured decals. */
function topPatch(f: FamilySpec, fam: BodyFamily, x0: number, x1: number, zA: number, zB: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = []; const N = 10
  for (let i = 0; i < N; i++) {
    const za = zA + (zB - zA) * (i / N), zb = zA + (zB - zA) * ((i + 1) / N); const ya = topAtSpec(f, fam, za) + 0.014, yb = topAtSpec(f, fam, zb) + 0.014
    const a = V(x0, ya, za), b = V(x1, ya, za), c = V(x1, yb, zb), d = V(x0, yb, zb)
    const ta = i / N, tb = (i + 1) / N
    ;[[a, 0, ta], [c, 1, tb], [b, 1, ta], [a, 0, ta], [d, 0, tb], [c, 1, tb]].forEach(([v, u, t]) => { const vv = v as THREE.Vector3; pos.push(vv.x, vv.y, vv.z); uv.push(u as number, 1 - (t as number)) })
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g
}
function topAtSpec(f: FamilySpec, _fam: BodyFamily, z: number): number {
  let y = interp(f.hull as unknown as number[][], z, 5)
  if (f.roof) {
    const r = [...f.roof].sort((a, b) => a[0] - b[0])
    if (z >= r[0][0] && z <= r[r.length - 1][0]) y = Math.max(y, interp(r as unknown as number[][], z, 1))
  }
  return y
}

function spinnableRim(style: string, R: number, W: number): THREE.BufferGeometry[] {
  const gs: THREE.BufferGeometry[] = []; const rr = R * 0.66
  const disc = (r: number, seg: number, w: number, x: number) => { const g = new THREE.CylinderGeometry(r, r, w, seg); g.rotateZ(Math.PI / 2); g.translate(x, 0, 0); return g }
  const spoke = (n: number, len: number, wd: number, th: number, twist = 0) => { for (let i = 0; i < n; i++) { const g = new THREE.BoxGeometry(th, len, wd); g.translate(0, len / 2, 0); g.rotateX(twist); g.rotateX((i / n) * Math.PI * 2); g.translate(W / 2 - 0.02, 0, 0); gs.push(g) } }
  switch (style) {
    case 'five': gs.push(disc(rr * 0.3, 8, W * 0.9, 0)); spoke(5, rr, R * 0.13, 0.05); break
    case 'mesh': gs.push(disc(rr, 10, 0.04, W / 2 - 0.03)); spoke(8, rr, R * 0.05, 0.06); break
    case 'turbo': gs.push(disc(rr * 0.28, 8, W * 0.9, 0)); spoke(6, rr, R * 0.18, 0.04, 0.5); break
    case 'split': gs.push(disc(rr, 12, 0.05, W / 2 - 0.04)); gs.push(disc(rr * 0.55, 12, 0.07, W / 2 - 0.02)); break
    case 'rally': gs.push(disc(rr * 1.02, 8, 0.06, W / 2 - 0.04)); for (let i = 0; i < 6; i++) { const g = new THREE.CylinderGeometry(0.03, 0.03, 0.08, 5); g.rotateZ(Math.PI / 2); g.translate(W / 2 - 0.02, Math.cos(i * 1.047) * rr * 0.6, Math.sin(i * 1.047) * rr * 0.6); gs.push(g) } break
    case 'gold': gs.push(disc(rr * 0.35, 8, W * 0.9, 0)); spoke(5, rr * 1.0, R * 0.16, 0.05); gs.push(disc(rr, 14, 0.03, W / 2 - 0.05)); break
    default: gs.push(disc(rr, 6, 0.05, W / 2 - 0.03)); gs.push(disc(rr * 0.3, 6, 0.09, W / 2 - 0.02))
  }
  return gs
}

export function buildCar(family: BodyFamily, cos: Cosmetics, opts: { shadow?: boolean } = {}): BuiltCar {
  const f = SPECS[family]; const B = emptyBucket(); const H = f.hull as unknown as number[][]
  const paint = col(cos.paint), accent = col(cos.accent), dark = col('#15172a')
  let wideX = 1, lift = 0
  if (cos.conversion === 'wide') wideX = 1.12
  if (cos.conversion === 'riser') lift = 0.2

  // ----- hull loft (one ring per authored station) -----
  const rings = f.hull.map(([z, w, wb, y0, ym, y1]) => [V(-wb, y0, z), V(wb, y0, z), V(w, ym, z), V(w * f.chamfer, y1, z), V(-w * f.chamfer, y1, z), V(-w, ym, z)])
  const zs = f.hull.map(s => s[0])
  const inCockpit = (i: number) => !!f.open && zs[i] >= f.open.z0 - 1e-6 && zs[i + 1] <= f.open.z1 + 1e-6 && zs[i] !== zs[i + 1] && f.hull[i][5] === f.open.floor
  const grad = (v: THREE.Vector3) => Math.min(1, Math.max(0, (v.z + f.length / 2) / f.length))
  const liveryColor = (seg: number, edge: number, v: THREE.Vector3): THREE.Color => {
    if (family === 'roadster' && edge === 3 && inCockpit(seg)) return dark
    switch (cos.livery) {
      case 'split': return edge <= 1 || edge === 2 || edge === 5 ? accent : paint
      case 'hex': return (seg + edge) % 2 === 0 ? accent : paint
      case 'chevron': return seg % 3 === 1 && edge >= 2 && edge <= 5 ? accent : paint
      case 'circuit': { const u = grad(v); return (u > 0.3 && u < 0.37) || (u > 0.6 && u < 0.67) || edge <= 1 ? accent : paint }
      case 'sunset': { const t = 1 - grad(v); return paint.clone().lerp(accent, t * t) }
      default: return paint
    }
  }
  loft(B, { rings, mat: () => 'body', color: liveryColor, capRear: 'body', capFront: 'body' }, paint)

  // ----- cabin / greenhouse -----
  if (f.roof) {
    const r = [...f.roof].sort((a, b) => a[0] - b[0])
    const cab = r.map(([z, y, hw]) => { const base = interp(H, z, 5); const bw = interp(H, z, 1) * f.chamfer * 0.97; const top = Math.max(y, base + 0.02); return [V(-bw, base, z), V(bw, base, z), V(hw, top, z), V(-hw, top, z)] })
    const lastSeg = cab.length - 2
    const roadster = family === 'roadster'
    loft(B, {
      rings: cab, skip: roadster ? [0, 1, 3] : [0],
      mat: (seg, edge) => (edge === 2 ? (seg === 0 || seg === lastSeg ? 'glass' : 'body') : 'glass'),
      color: () => paint, capRear: roadster ? null : (family === 'hatch' ? 'trim' : 'body'), capFront: roadster ? null : 'body',
    }, paint)
  }
  if (cos.conversion === 'hardtop' && family === 'roadster') {
    const st = [[-0.95, 0.7, 0.56], [-0.7, 1.02, 0.56], [0.45, 1.02, 0.56], [0.72, 0.64, 0.6]]
    const cab = st.map(([z, y, hw]) => { const base = 0.6; return [V(-0.85, base, z), V(0.85, base, z), V(hw, y, z), V(-hw, y, z)] })
    loft(B, { rings: cab, skip: [0], mat: (s, e) => (e === 2 ? (s === 2 ? 'glass' : 'body') : 'glass'), color: () => paint, capRear: 'body', capFront: 'body' }, paint)
  }

  // ----- wheels, arches, tires -----
  const wz = [f.wheelbase / 2, -f.wheelbase / 2]; const R = f.wheelR * (cos.conversion === 'riser' ? 1.12 : 1), W = f.wheelW
  const wheelParts: { x: number; y: number; z: number; geo: THREE.BufferGeometry }[] = []
  const tireCol = col('#15161f'), rimCol = col(cos.rim)
  for (const z of wz) for (const sgn of [-1, 1]) {
    const hw = interp(H, z, 1); const x = sgn * (hw * wideX - W / 2 + 0.05)
    // each wheel is its own small mesh (tire + rim merged, vertex-coloured) so it can spin
    const parts: THREE.BufferGeometry[] = []
    const tire = new THREE.CylinderGeometry(R, R, W, 12); tire.rotateZ(Math.PI / 2); parts.push(finalize(tire, tireCol))
    const rimR = family === 'rally' ? 1.0 : 1
    for (const g of spinnableRim(cos.wheel, R * rimR, W)) { const gg = g.clone(); if (sgn < 0) gg.rotateY(Math.PI); parts.push(finalize(gg, rimCol)) }
    const wm = mergeGeometries(parts, false); if (wm) wheelParts.push({ x, y: R + lift, z, geo: wm })
    // fender dome: half cylinder shell over the wheel (flared on rally / wide conversion)
    const flare = (family === 'rally' ? 0.1 : 0.05) + (cos.conversion === 'wide' ? 0.05 : 0)
    // open-ended shell so the rim stays visible; double-sided via a mirrored copy
    const dome = new THREE.CylinderGeometry(R + flare, R + flare, W + 0.1 + flare, 12, 1, true, 0, Math.PI)
    dome.rotateZ(Math.PI / 2); dome.rotateY(0)
    dome.applyMatrix4(new THREE.Matrix4().makeTranslation(x - sgn * 0.02, R + lift, z)); B.body.push(finalize(dome, paint)); { const d2 = dome.clone(); d2.scale(0.985, 0.985, 1); const idx = d2.index; if (idx) { const a = idx.array as Uint16Array | Uint32Array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t } } B.trim.push(finalize(d2)) }
    if (family === 'rally' && z < 0) B.trim.push(finalize(boxG(0.03, 0.3, 0.2, [x + sgn * (W / 2 - 0.02), R * 0.5 + lift, z - R * 1.05])))
  }

  // ----- lights (identity anchors) -----
  const nose = f.hull[f.hull.length - 1][0], tail = f.hull[0][0]
  const headY = (family === 'hatch' ? 0.52 : family === 'rally' ? 0.62 : 0.4) + lift
  const lightMat: Record<BodyFamily, () => void> = {
    coupe: () => { for (const s of [-1, 1]) { B.light.push(finalize(boxG(0.42, 0.07, 0.06, [s * 0.5, 0.45, nose - 0.05], [0, s * 0.3, s * 0.12]))) } B.tail.push(finalize(boxG(1.35, 0.08, 0.05, [0, 0.64, tail + 0.04]))) },
    hatch: () => { for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(0.17, 0.17, 0.06, 6); g.rotateX(Math.PI / 2); g.translate(s * 0.56, 0.5 + lift, nose - 0.02); B.light.push(finalize(g)); B.tail.push(finalize(boxG(0.1, 0.46, 0.05, [s * 0.72, 0.78, tail + 0.02]))); B.tail.push(finalize(boxG(0.28, 0.08, 0.05, [s * 0.58, 0.58, tail + 0.02]))) } },
    roadster: () => { for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(0.15, 0.15, 0.07, 10); g.rotateX(Math.PI / 2); g.translate(s * 0.55, headY, nose - 0.05); B.light.push(finalize(g)); const t = new THREE.CylinderGeometry(0.09, 0.09, 0.05, 8); t.rotateX(Math.PI / 2); t.translate(s * 0.55, 0.46, tail + 0.02); B.tail.push(finalize(t)) } },
    rally: () => { for (const s of [-1, 1]) { B.light.push(finalize(boxG(0.28, 0.24, 0.07, [s * 0.58, headY, nose - 0.03]))); B.tail.push(finalize(boxG(0.18, 0.32, 0.05, [s * 0.78, 0.84 + lift, tail + 0.03]))) } B.trim.push(finalize(boxG(1.5, 0.12, 0.12, [0, 0.9 + lift, 1.1]))); for (let i = 0; i < 4; i++) B.light.push(finalize(boxG(0.2, 0.09, 0.05, [-0.5 + i * 0.33, 0.9 + lift, 1.17]))) },
  }
  lightMat[family]()
  { // side mirrors and twin exhausts: small details that make each shape read as a real car
    const zf = f.roof ? Math.max(...f.roof.map(r => r[0])) : nose - 1.0
    for (const sg of [-1, 1]) {
      B.body.push(finalize(boxG(0.14, 0.08, 0.1, [sg * (interp(H, zf - 0.1, 1) * f.chamfer + 0.1) * 1, interp(H, zf - 0.1, 5) + 0.08 + lift, zf - 0.1]), paint))
      const ex = new THREE.CylinderGeometry(0.055, 0.065, 0.2, 8); ex.rotateX(Math.PI / 2); ex.translate(sg * 0.34, 0.24 + lift, tail - 0.03); B.metal.push(finalize(ex))
    }
  }
  if (family === 'rally') B.trim.push(finalize(boxG(0.34, 0.14, 0.5, [0, 1.58 + lift, 0.0], [0.15, 0, 0])))
  if (family === 'coupe') { B.trim.push(finalize(boxG(1.2, 0.06, 0.06, [0, 0.26, nose - 0.02]))) }
  if (family === 'roadster') {
    for (const z of [-0.78, -1.02]) { const h = z === -0.78 ? 0.98 : 0.82; for (const s of [-1, 1]) B.accent.push(finalize(boxG(0.07, h - 0.4, 0.07, [s * 0.5, 0.4 + (h - 0.4) / 2, z]))); B.accent.push(finalize(boxG(1.07, 0.07, 0.07, [0, h, z]))) }
    for (const s of [-1, 1]) { B.trim.push(finalize(boxG(0.34, 0.26, 0.4, [s * 0.3, 0.54, -0.25]))); B.body.push(finalize(boxG(0.1, 0.2, f.open!.z1 - f.open!.z0, [s * 0.82, 0.5, (f.open!.z0 + f.open!.z1) / 2]), paint)) }
  }

  // ----- spoiler -----
  const sp = cos.spoiler === 'stock' ? f.spoiler.stock : cos.spoiler
  if (sp !== 'none') {
    const { z, y, w } = f.spoiler; const sw = w * (sp === 'gt' ? 1.2 : 1) + (family === 'rally' ? 0.1 : 0)
    if (sp === 'lip') B.body.push(finalize(boxG(sw * 1.7, 0.05, 0.22, [0, y + 0.03, z], [0.18, 0, 0]), paint))
    else if (sp === 'duck') { B.body.push(finalize(boxG(sw * 1.8, 0.07, 0.3, [0, y + 0.08, z - 0.02], [0.3, 0, 0]), paint)) }
    else {
      const h = sp === 'tall' ? 0.42 : sp === 'gt' ? 0.5 : 0.28; const d = sp === 'gt' ? 0.46 : 0.34
      B.accent.push(finalize(boxG(sw * 2, 0.06, d, [0, y + h, z], [0.08, 0, 0])))
      for (const s of [-1, 1]) { B.trim.push(finalize(boxG(0.05, h, 0.07, [s * sw * 0.6, y + h / 2, z + 0.04]))); B.accent.push(finalize(boxG(0.04, 0.16, d + 0.04, [s * sw, y + h + 0.04, z]))) }
    }
  }

  // ----- body kits (cosmetic, preserve silhouette anchors) -----
  const k = f.kit
  if (cos.kit !== 'stock') {
    const kk = cos.kit
    B.accent.push(finalize(boxG(k.hw * 1.6, 0.06, 0.2, [0, k.y0 + 0.03 + lift, k.frontZ + 0.02])))
    for (const s of [-1, 1]) B.accent.push(finalize(boxG(0.07, 0.1, f.wheelbase - f.wheelR * 1.9, [s * (k.hw - 0.04) * wideX, k.y0 + 0.08 + lift, 0])))
    if (kk === 'sport') B.accent.push(finalize(boxG(k.hw * 1.4, 0.09, 0.2, [0, k.y0 + 0.08 + lift, k.rearZ - 0.02])))
    if (kk === 'street') { B.accent.push(finalize(boxG(k.hw * 1.7, 0.18, 0.18, [0, k.y0 + 0.12 + lift, k.frontZ + 0.04]))); B.accent.push(finalize(boxG(k.hw * 1.7, 0.18, 0.18, [0, k.y0 + 0.12 + lift, k.rearZ - 0.04]))); for (const s of [-1, 1]) B.trim.push(finalize(boxG(0.2, 0.03, 0.4, [s * 0.3, interp(H, 0.9, 5) + 0.02 + lift, 0.95], [0.1, 0, 0]))) }
    if (kk === 'track') { for (const s of [-1, 1]) B.accent.push(finalize(boxG(0.22, 0.04, 0.2, [s * (k.hw - 0.1), k.y0 + 0.2 + lift, k.frontZ - 0.1], [0, 0, s * 0.4]))); B.accent.push(finalize(boxG(k.hw * 2, 0.06, 0.26, [0, k.y0 + 0.06 + lift, k.rearZ - 0.08]))) }
  }
  if (cos.conversion === 'wide') for (const z of wz) for (const s of [-1, 1]) B.accent.push(finalize(boxG(0.1, 0.07, R * 2 + 0.2, [s * (interp(H, z, 1) * wideX + 0.04), R * 1.55, z])))

  // ----- decals -----
  const decalMats: { geo: THREE.BufferGeometry; tex?: THREE.CanvasTexture; color?: string }[] = []
  const skipOpen: [number, number] | undefined = f.open ? [f.open.z0 - 0.02, f.open.z1 + 0.02] : undefined
  const zA = tail + 0.12, zB = nose - 0.1
  if (cos.decal === 'stripe') decalMats.push({ geo: ribbonTop(f, family, -0.13, 0.13, zA, zB, skipOpen), color: cos.accent })
  if (cos.decal === 'dual') { decalMats.push({ geo: ribbonTop(f, family, -0.22, -0.13, zA, zB, skipOpen), color: cos.accent }); decalMats.push({ geo: ribbonTop(f, family, 0.13, 0.22, zA, zB, skipOpen), color: cos.accent }) }
  if (cos.decal === 'num7') for (const s of [-1, 1]) { const zc = family === 'roadster' ? -0.3 : 0.1; decalMats.push({ geo: sidePatch(f, zc - 0.3, zc + 0.3, 0.1, 0.9, s, 'upper', 2), tex: numberTex(cos.accent) }) }
  if (cos.decal === 'optimum') { const zFront = f.roof ? Math.max(...f.roof.map(r => r[0])) + 0.08 : nose - 1.3; const zb = nose - 0.18, za = Math.max(zFront, zb - 0.5); decalMats.push({ geo: topPatch(f, family, -0.42, 0.42, za, zb), tex: logoTex() }) }
  if (cos.decal === 'checker') for (const s of [-1, 1]) decalMats.push({ geo: sidePatch(f, tail + 0.3, nose - 0.3, 0.1, 0.55, s, 'upper', 8), tex: checkTex(cos.accent) })
  if (cos.decal === 'arrow') for (const s of [-1, 1]) for (const [a, b] of [[-0.7, -0.35], [-0.3, 0.05]]) { const g = new THREE.BufferGeometry(); const p = [sideP(f, a, 0.1, s, 'lower'), sideP(f, b, 0.5, s, 'lower'), sideP(f, a, 0.9, s, 'lower')]; const pos: number[] = []; (s > 0 ? p : [p[0], p[2], p[1]]).forEach(v => pos.push(v.x, v.y, v.z)); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); decalMats.push({ geo: g, color: cos.accent }) }

  // ----- assemble: merge per material -----
  const finish = cos.finish
  const mats: Record<Key, THREE.Material> = {
    body: new THREE.MeshPhysicalMaterial({ vertexColors: true, flatShading: true, roughness: finish === 'gloss' ? 0.2 : finish === 'metallic' ? 0.3 : 0.75, metalness: finish === 'metallic' ? 0.7 : 0.05, clearcoat: finish === 'gloss' ? 1 : finish === 'metallic' ? 0.7 : 0.15, clearcoatRoughness: 0.12, envMapIntensity: finish === 'matte' ? 0.5 : 1.1 }),
    metal: new THREE.MeshStandardMaterial({ color: '#b9bfcc', flatShading: true, roughness: 0.25, metalness: 0.9 }),
    trim: new THREE.MeshStandardMaterial({ color: '#1b1d30', flatShading: true, roughness: 0.7 }),
    glass: new THREE.MeshStandardMaterial({ color: '#10152b', flatShading: true, roughness: 0.15, metalness: 0.4, side: THREE.DoubleSide }),
    light: new THREE.MeshStandardMaterial({ color: '#fff7d1', emissive: '#fff2b0', emissiveIntensity: 1.6, flatShading: true }),
    tail: new THREE.MeshStandardMaterial({ color: '#ff3a3a', emissive: '#ff1a1a', emissiveIntensity: 1.2, flatShading: true }),
    tire: new THREE.MeshStandardMaterial({ color: '#15161f', flatShading: true, roughness: 0.9 }),
    rim: new THREE.MeshStandardMaterial({ color: cos.rim, flatShading: true, roughness: 0.35, metalness: 0.5 }),
    accent: new THREE.MeshStandardMaterial({ color: cos.accent, flatShading: true, roughness: 0.6 }),
    decal: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  }
  const group = new THREE.Group(); const disposables: { dispose(): void }[] = []
  for (const key of Object.keys(B) as Key[]) {
    if (!B[key].length || key === 'decal') continue
    const gs = B[key].map(g => { if (key === 'body') return g.getAttribute('color') ? g : finalize(g, paint); if (g.getAttribute('color')) g.deleteAttribute('color'); return g })
    if (import.meta.env?.DEV) { const sig = (g: THREE.BufferGeometry) => Object.keys(g.attributes).sort().join(',') + (g.index ? '+idx' : ''); const set = new Set(gs.map(sig)); if (set.size > 1) console.error('attr mismatch', family, key, [...set], gs.map(sig)) }
    const merged = mergeGeometries(gs, false); if (!merged) continue
    const mesh = new THREE.Mesh(merged, mats[key]); mesh.userData.key = key; group.add(mesh); disposables.push(merged)
  }
  for (const d of decalMats) {
    const g = finalize(d.geo)
    const m = d.tex ? new THREE.MeshBasicMaterial({ map: d.tex, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }) : new THREE.MeshBasicMaterial({ color: d.color, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(g, m); group.add(mesh); disposables.push(g, m)
  }
  const wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55, metalness: 0.3 }); disposables.push(wheelMat)
  const wheels: THREE.Group[] = []
  for (const w of wheelParts) { const wg = new THREE.Group(); wg.userData.key = 'wheel'; wg.position.set(w.x, w.y, w.z); wg.add(new THREE.Mesh(w.geo, wheelMat)); group.add(wg); wheels.push(wg); disposables.push(w.geo) }
  // body (hull + cabin) is lifted and widened for conversions; wheels were placed already.
  if (lift || wideX !== 1) group.children.forEach(ch => { const k = (ch as THREE.Mesh).userData.key; if (k !== 'wheel') { ch.position.y += lift; ch.scale.x *= wideX } })
  if (opts.shadow) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64)
    const tx = new THREE.CanvasTexture(c); const sm = new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false })
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(f.length * 1.25, f.length * 0.7), sm); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.01; group.add(sh); disposables.push(sh.geometry, sm, tx)
  }
  disposables.push(...Object.values(mats))
  return { group, spec: f, wheels, wheelR: R, tailMat: mats.tail as THREE.MeshStandardMaterial, lightMat: mats.light as THREE.MeshStandardMaterial, dispose: () => disposables.forEach(d => d.dispose()) }
}
