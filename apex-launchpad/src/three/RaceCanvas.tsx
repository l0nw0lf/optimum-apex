import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { buildCar } from './carBuilder'
import { PATHS } from './trackPaths'
import { defaultCosmetics } from '../game/garage'
import type { Race } from '../game/sim'
import type { Track } from '../data/tracks'
import type { Cosmetics } from '../game/garage'

export interface RaceCanvasProps {
  race: Race; track: Track; cosFor: (id: string) => Cosmetics; tint?: (id: string) => string | undefined
  speed: number; cam: 'chase' | 'top'; paused: boolean; onFrame: (race: Race) => void
  /** Called every rendered frame (for audio that must follow the engine smoothly). */
  onTick?: (race: Race, dt: number) => void
  reduced?: boolean; lowFx?: boolean
}
const DT = 0.25
const isDone = (r: Race) => r.phase === 'finished'
const isCountdown = (r: Race) => r.phase === 'countdown'
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t) }
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

function tex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t
}

export function RaceCanvas(p: RaceCanvasProps) {
  const host = useRef<HTMLDivElement>(null)
  const live = useRef(p); live.current = p

  useEffect(() => {
    const el = host.current!; const { race, track } = live.current
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)
    let quality = live.current.lowFx ? 0 : mobile ? 1 : 2 // 0 low, 1 medium, 2 high. Adapts down if frames are slow.
    const renderer = new THREE.WebGLRenderer({ antialias: quality > 0, powerPreference: 'high-performance' })
    const setRatio = () => renderer.setPixelRatio(quality === 0 ? 1 : Math.min(quality === 1 ? 1.5 : 1.75, window.devicePixelRatio || 1))
    setRatio(); el.appendChild(renderer.domElement)
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block'
    renderer.shadowMap.enabled = quality >= 2; renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05
    const sc = new THREE.Scene()
    const disposables: { dispose(): void }[] = []
    const track$ = track.colors
    // sky: vertical gradient
    const skyTex = tex(4, 256, g => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, new THREE.Color(track$.sky).multiplyScalar(0.55).getStyle()); gr.addColorStop(0.62, track$.sky); gr.addColorStop(1, new THREE.Color(track$.sky).lerp(new THREE.Color('#ffffff'), 0.25).getStyle()); g.fillStyle = gr; g.fillRect(0, 0, 4, 256) }, false)
    sc.background = skyTex; sc.fog = new THREE.Fog(track$.sky, 110, 520); disposables.push(skyTex)
    const pm = new THREE.PMREMGenerator(renderer); const env = pm.fromScene(new RoomEnvironment(), 0.04); sc.environment = env.texture; sc.environmentIntensity = track.id === 'optimum' ? 0.55 : 0.8; disposables.push(env, pm)
    sc.add(new THREE.HemisphereLight('#dfe6ff', track$.ground, 0.9))
    const sun = new THREE.DirectionalLight('#fff1d6', 2.4); sun.position.set(80, 120, 40); sc.add(sun); sc.add(sun.target)
    if (renderer.shadowMap.enabled) { sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const sh = sun.shadow.camera; sh.left = -46; sh.right = 46; sh.top = 46; sh.bottom = -46; sh.near = 10; sh.far = 320; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.4 }
    const cam = new THREE.PerspectiveCamera(60, 1, 0.5, 1000)

    // ---- centre line, rescaled to the sim lap length ----
    const raw = PATHS[track.id].map(([x, y, z]) => new THREE.Vector3(x, y, z))
    let curve = new THREE.CatmullRomCurve3(raw, true, 'centripetal'); curve.arcLengthDivisions = 1000
    const k = race.lapLen / curve.getLength(); curve = new THREE.CatmullRomCurve3(raw.map(v => v.clone().multiplyScalar(k)), true, 'centripetal'); curve.arcLengthDivisions = 1400
    const N = 1200, ROAD = 18
    const P: THREE.Vector3[] = [], Tg: THREE.Vector3[] = [], Nm: THREE.Vector3[] = []
    for (let i = 0; i <= N; i++) { const u = i / N; const pt = curve.getPointAt(u % 1), tg = curve.getTangentAt(u % 1); P.push(pt); Tg.push(tg); Nm.push(new THREE.Vector3(tg.z, 0, -tg.x).normalize()) }
    const bounds = new THREE.Box3().setFromPoints(P)
    const stepLen = race.lapLen / N
    const frameAt = (d: number) => { const u = (((d % race.lapLen) + race.lapLen) % race.lapLen) / race.lapLen; const pt = curve.getPointAt(u), tg = curve.getTangentAt(u); return { pt, tg, nm: new THREE.Vector3(tg.z, 0, -tg.x).normalize() } }

    /** Strip along the track between two lateral offsets, with UVs (u across, v along in `uvLen` metres) and optional vertex colours. */
    const strip = (o0: number, o1: number, y: number, o: { color?: (i: number) => THREE.Color | null; uvLen?: number; skip?: (i: number) => boolean } = {}) => {
      const pos: number[] = [], col: number[] = [], uv: number[] = []; const uvLen = o.uvLen ?? 12
      for (let i = 0; i < N; i++) {
        if (o.skip?.(i)) continue
        const c = o.color ? o.color(i) : null; if (o.color && !c) continue
        const a = P[i], b = P[i + 1], na = Nm[i], nb = Nm[i + 1]
        const q = [a.clone().addScaledVector(na, o0), a.clone().addScaledVector(na, o1), b.clone().addScaledVector(nb, o1), b.clone().addScaledVector(nb, o0)]
        for (const v of q) v.y += y
        const va = (i * stepLen) / uvLen, vb = ((i + 1) * stepLen) / uvLen; const uvs = [[0, va], [1, va], [1, vb], [0, vb]]
        for (const idx of [0, 2, 1, 0, 3, 2]) { pos.push(q[idx].x, q[idx].y, q[idx].z); uv.push(uvs[idx][0], uvs[idx][1]); if (c) col.push(c.r, c.g, c.b) }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); disposables.push(g); return g
    }
    const addMesh = (g: THREE.BufferGeometry, m: THREE.Material, o: { cast?: boolean; receive?: boolean; order?: number } = {}) => { const mesh = new THREE.Mesh(g, m); mesh.castShadow = !!o.cast; mesh.receiveShadow = !!o.receive; if (o.order) mesh.renderOrder = o.order; sc.add(mesh); disposables.push(m); return mesh }

    // asphalt: speckled texture, a darker racing line, tyre rubber near the edges
    const asphalt = tex(256, 256, g => {
      g.fillStyle = '#7a7d86'; g.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 2600; i++) { const v = 90 + Math.random() * 90; g.fillStyle = `rgba(${v},${v},${v + 6},${0.25 + Math.random() * 0.4})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2) }
      const gr = g.createLinearGradient(0, 0, 256, 0); gr.addColorStop(0, 'rgba(0,0,0,.18)'); gr.addColorStop(0.3, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,.14)'); gr.addColorStop(0.7, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.18)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256)
    }); disposables.push(asphalt)
    const road = new THREE.Color(track$.road).multiplyScalar(1.25)
    const roadMat = new THREE.MeshStandardMaterial({ map: asphalt, color: road, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide })
    addMesh(strip(-ROAD / 2, ROAD / 2, 0.02, { uvLen: 14 }), roadMat, { receive: true })
    // lane markings
    const white = new THREE.MeshStandardMaterial({ color: '#eef1fb', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 })
    addMesh(strip(-ROAD / 2 + 0.3, -ROAD / 2 + 0.75, 0.05), white); addMesh(strip(ROAD / 2 - 0.75, ROAD / 2 - 0.3, 0.05), white)
    addMesh(strip(-0.18, 0.18, 0.05, { skip: i => i % 6 >= 3 }), new THREE.MeshStandardMaterial({ color: '#ffd34d', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }))
    // curbs follow the simulated segment types, so the visuals line up with where cars brake and turn
    const segU: { a: number; b: number; t: string }[] = []; { let c = 0; for (const s of track.segments) { segU.push({ a: c / race.lapLen, b: (c + s.len) / race.lapLen, t: s.t }); c += s.len } }
    const typeAt = (i: number) => { const u = i / N; return segU.find(s => u >= s.a && u < s.b)?.t ?? 'straight' }
    const red = new THREE.Color('#e63946'), wh = new THREE.Color('#f4f4ff'), curbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })
    const curbCol = (i: number) => { const t = typeAt(i); if (t === 'straight' || t === 'climb') return null; return Math.floor(i / 2) % 2 ? red : wh }
    for (const side of [-1, 1]) addMesh(strip(side * (ROAD / 2), side * (ROAD / 2 + 1.6), 0.08, { color: curbCol }), curbMat, { receive: true })
    // run-off verge
    const verge = new THREE.Color(track$.ground).lerp(new THREE.Color('#000'), 0.12)
    for (const side of [-1, 1]) addMesh(strip(side * (ROAD / 2 + 1.6), side * (ROAD / 2 + 9), 0.0, {}), new THREE.MeshStandardMaterial({ color: verge, roughness: 1, side: THREE.DoubleSide }), { receive: true })
    // barriers: concrete wall with alternating colour blocks
    const bar1 = new THREE.Color(track.id === 'optimum' ? '#c9ced6' : '#e9ecf5'), bar2 = new THREE.Color(track.id === 'optimum' ? '#4b5262' : track$.accent)
    const wallGeo = (side: number) => {
      const pos: number[] = [], col: number[] = []; const o0 = side * (ROAD / 2 + 9), H = 1.25
      for (let i = 0; i < N; i++) {
        const c = Math.floor(i / 5) % 2 ? bar1 : bar2; const a = P[i], b = P[i + 1]
        const a0 = a.clone().addScaledVector(Nm[i], o0), b0 = b.clone().addScaledVector(Nm[i + 1], o0)
        const a1 = a0.clone(); a1.y += H; const b1 = b0.clone(); b1.y += H
        const inner = [a0, b0, b1, a1], idxs = side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]
        for (const idx of idxs) { pos.push(inner[idx].x, inner[idx].y, inner[idx].z); col.push(c.r, c.g, c.b) }
        const ao = a1.clone().addScaledVector(Nm[i], side * 0.5), bo = b1.clone().addScaledVector(Nm[i + 1], side * 0.5) // top face
        const top = [a1, b1, bo, ao]; for (const idx of [0, 1, 2, 0, 2, 3]) { pos.push(top[idx].x, top[idx].y, top[idx].z); col.push(c.r * 0.8, c.g * 0.8, c.b * 0.8) }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); disposables.push(g); return g
    }
    for (const side of [-1, 1]) addMesh(wallGeo(side), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, flatShading: true }), { cast: true, receive: true })

    // light trails: bright streaks flowing along the track edges (data moving around the loop). Stronger on the Optimum Circuit.
    const streak = tex(32, 128, g => { g.clearRect(0, 0, 32, 128); for (const [y0, len] of [[8, 40], [74, 26]]) { const gr = g.createLinearGradient(0, y0, 0, y0 + len); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(8, y0, 16, len) } }); disposables.push(streak)
    const trailCol = new THREE.Color(track.id === 'optimum' ? '#dfe6f5' : track$.accent); const trailMats: THREE.MeshBasicMaterial[] = []
    for (const [o, w, y] of [[-ROAD / 2 - 2.2, 0.5, 0.12], [ROAD / 2 + 1.7, 0.5, 0.12]] as const) {
      const m = new THREE.MeshBasicMaterial({ map: streak.clone(), color: trailCol, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: track.id === 'optimum' ? 0.95 : 0.5 }); m.map!.wrapS = m.map!.wrapT = THREE.RepeatWrapping; m.map!.needsUpdate = true
      addMesh(strip(o, o + w, y, { uvLen: 40 }), m, { order: 2 }); trailMats.push(m); disposables.push(m.map!)
    }
    if (track.id === 'optimum') { // a second, wider ghost lane of trails down the middle of the grid straight, like a data stream
      const m = new THREE.MeshBasicMaterial({ map: streak.clone(), color: '#9fb4ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.35 }); m.map!.wrapS = m.map!.wrapT = THREE.RepeatWrapping; m.map!.needsUpdate = true
      addMesh(strip(-ROAD / 2 + 1.4, -ROAD / 2 + 1.9, 0.11, { uvLen: 55 }), m, { order: 2 }); trailMats.push(m); disposables.push(m.map!)
    }
    // ground
    const groundY = bounds.min.y - 0.6
    const groundMat = new THREE.MeshStandardMaterial({ color: track$.ground, roughness: 1 })
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), groundMat); ground.rotation.x = -Math.PI / 2; ground.position.y = groundY; ground.receiveShadow = true; sc.add(ground); disposables.push(ground.geometry, groundMat)

    // start / finish gantry with five start lights, plus painted staggered grid slots
    const g0 = P[0], t0 = Tg[0]
    const gantry = new THREE.Group()
    const postMat = new THREE.MeshStandardMaterial({ color: '#2b2f4a', flatShading: true, metalness: 0.4, roughness: 0.5 }); disposables.push(postMat)
    for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(1, 10, 1), postMat); post.position.set(s * (ROAD / 2 + 3.5), 5, 0); post.castShadow = true; gantry.add(post); disposables.push(post.geometry) }
    const barMat = new THREE.MeshStandardMaterial({ color: '#1b1e33', flatShading: true, metalness: 0.5, roughness: 0.4 }); disposables.push(barMat)
    const bar = new THREE.Mesh(new THREE.BoxGeometry(ROAD + 9, 2.6, 1.2), barMat); bar.position.y = 9.6; gantry.add(bar); disposables.push(bar.geometry)
    const accentStrip = new THREE.Mesh(new THREE.BoxGeometry(ROAD + 9, 0.25, 1.25), new THREE.MeshBasicMaterial({ color: track$.accent })); accentStrip.position.y = 8.2; gantry.add(accentStrip); disposables.push(accentStrip.geometry, accentStrip.material as THREE.Material)
    const lampGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.3, 14); lampGeo.rotateX(Math.PI / 2); disposables.push(lampGeo)
    const lamps: THREE.MeshStandardMaterial[] = []
    for (let i = 0; i < 5; i++) {
      const m = new THREE.MeshStandardMaterial({ color: '#2a0a0a', emissive: '#ff1a1a', emissiveIntensity: 0, roughness: 0.4 }); lamps.push(m); disposables.push(m)
      const l = new THREE.Mesh(lampGeo, m); l.position.set((i - 2) * 2.2, 9.6, -0.7); gantry.add(l)
      const l2 = new THREE.Mesh(lampGeo, m); l2.position.set((i - 2) * 2.2, 9.6, 0.7); gantry.add(l2)
    }
    gantry.position.copy(g0); gantry.rotation.y = Math.atan2(t0.x, t0.z); sc.add(gantry)
    const cvs = tex(128, 16, g => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#10121f' : '#f4f4ff'; g.fillRect(x * 8, y * 8, 8, 8) } }, false); cvs.magFilter = THREE.NearestFilter; disposables.push(cvs)
    const lineMat = new THREE.MeshBasicMaterial({ map: cvs, polygonOffset: true, polygonOffsetFactor: -3 }); disposables.push(lineMat)
    const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD, 3), lineMat); line.rotation.x = -Math.PI / 2; line.position.set(0, 0.09, 0); const lg = new THREE.Group(); lg.add(line); lg.position.copy(g0); lg.rotation.y = Math.atan2(t0.x, t0.z); sc.add(lg); disposables.push(line.geometry)
    // grid boxes
    const boxTex = tex(64, 128, g => { g.clearRect(0, 0, 64, 128); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 7; g.beginPath(); g.moveTo(6, 124); g.lineTo(6, 6); g.lineTo(58, 6); g.lineTo(58, 124); g.stroke() }, false); disposables.push(boxTex)
    {
      const pos: number[] = [], uv: number[] = []
      for (let slot = 0; slot < race.cars.length; slot++) {
        const row = Math.floor(slot / 2), colm = slot % 2; const d = -(row * 14 + colm * 7) - 1; const f = frameAt(d); const lat = colm ? 3.2 : -3.2
        const c = f.pt.clone().addScaledVector(f.nm, lat); const hw = 1.25, hl = 2.5
        const q = [c.clone().addScaledVector(f.nm, -hw).addScaledVector(f.tg, -hl), c.clone().addScaledVector(f.nm, hw).addScaledVector(f.tg, -hl), c.clone().addScaledVector(f.nm, hw).addScaledVector(f.tg, hl), c.clone().addScaledVector(f.nm, -hw).addScaledVector(f.tg, hl)]
        for (const v of q) v.y += 0.07
        const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]]; for (const idx of [0, 2, 1, 0, 3, 2]) { pos.push(q[idx].x, q[idx].y, q[idx].z); uv.push(uvs[idx][0], uvs[idx][1]) }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); disposables.push(g)
      addMesh(g, new THREE.MeshBasicMaterial({ map: boxTex, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, depthWrite: false }), { order: 1 })
    }

    // ---- scenery: seeded, kept off the road, merged into two draw calls (flat colours + glowing parts) ----
    let rs = (track.id.charCodeAt(0) * 9973 + track.id.length * 131) >>> 0; const rnd = () => { rs = (rs * 1664525 + 1013904223) >>> 0; return rs / 4294967296 }
    const solid: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = []
    const put = (list: THREE.BufferGeometry[], g: THREE.BufferGeometry, color: string | THREE.Color, at: THREE.Vector3, sx = 1, sy = 1, sz = 1, ry = 0) => {
      const n = g.index ? g.toNonIndexed() : g.clone(); n.deleteAttribute('uv'); const c = new THREE.Color(color); const cnt = n.getAttribute('position').count; const a = new Float32Array(cnt * 3)
      for (let i = 0; i < cnt; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b } n.setAttribute('color', new THREE.BufferAttribute(a, 3))
      n.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz))); list.push(n)
    }
    const box = new THREE.BoxGeometry(1, 1, 1), cone = new THREE.ConeGeometry(1, 1, 6), cyl = new THREE.CylinderGeometry(1, 1, 1, 8), ball = new THREE.IcosahedronGeometry(1, 0)
    const farFromRoad = (x: number, z: number, d: number) => { for (let j = 0; j < N; j += 10) { const dx = P[j].x - x, dz = P[j].z - z; if (dx * dx + dz * dz < d * d) return false } return true }
    const count = quality === 0 ? 120 : 220
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(rnd() * N), side = rnd() < 0.5 ? -1 : 1, off = ROAD / 2 + 16 + rnd() * 130
      const pt = P[idx].clone().addScaledVector(Nm[idx], side * off); if (!farFromRoad(pt.x, pt.z, ROAD / 2 + 14)) continue
      const base = new THREE.Vector3(pt.x, groundY, pt.z)
      if (track.id === 'city') { const h = 14 + rnd() * 70, w = 10 + rnd() * 16; const c = ['#3e4678', '#505a9a', '#2f3566', '#6b4a8a'][Math.floor(rnd() * 4)]; put(solid, box, c, base.clone().setY(groundY + h / 2), w, h, w, rnd() * 3); if (rnd() < 0.5) for (let r = 0; r < 4; r++) put(glow, box, '#ffb15c', base.clone().setY(groundY + 4 + rnd() * (h - 6)), w * 1.01, 0.8, w * 1.01, 0) }
      else if (track.id === 'coast') { const h = 7 + rnd() * 5; put(solid, cyl, '#8a5a3a', base.clone().setY(groundY + h / 2), 0.35, h, 0.35); put(solid, cone, rnd() < 0.5 ? '#2fa36b' : '#3cbf7a', base.clone().setY(groundY + h + 1.2), 3.4, 3.4, 3.4); }
      else if (track.id === 'ridge') { const h = 10 + rnd() * 18; put(solid, cyl, '#5a3c28', base.clone().setY(groundY + 1.2), 0.5, 2.4, 0.5); put(solid, cone, rnd() < 0.8 ? '#2e7d4f' : '#4f6f5a', base.clone().setY(groundY + h / 2 + 1.5), 3 + rnd() * 3, h, 3 + rnd() * 3); if (rnd() < 0.25) put(solid, ball, '#7a7f8c', base.clone().setY(groundY + 1), 2 + rnd() * 3, 1.5 + rnd() * 2, 2 + rnd() * 3) }
      else if (track.id === 'optimum') { const h = 16 + rnd() * 26; put(solid, cyl, '#8b93a3', base.clone().setY(groundY + h / 2), 0.9, h, 0.9); put(glow, cyl, '#dfe6f5', base.clone().setY(groundY + h + 0.4), 1.5, 0.8, 1.5); if (rnd() < 0.4) put(solid, box, '#2b303c', base.clone().setY(groundY + 5), 9, 10, 9, rnd() * 3); put(glow, box, '#9fb4ff', base.clone().setY(groundY + h * 0.55), 0.2, h * 0.7, 1.3) }
      else { if (rnd() < 0.55) { put(solid, ball, '#d9a867', base.clone().setY(groundY), 18 + rnd() * 26, 5 + rnd() * 8, 18 + rnd() * 26) } else { put(solid, cyl, '#3f8a4f', base.clone().setY(groundY + 2.2), 0.55, 4.4, 0.55); put(solid, cyl, '#3f8a4f', base.clone().setY(groundY + 3.2), 0.3, 1.8, 0.3) } }
    }
    for (const [list, emissive] of [[solid, false], [glow, true]] as const) {
      if (!list.length) continue; const g = mergeGeometries(list, false); if (!g) continue
      const m = emissive ? new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 })
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = false; mesh.receiveShadow = !emissive; sc.add(mesh); disposables.push(g, m)
    }
    // sea for the coast track
    if (track.id === 'coast') { const sea = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), new THREE.MeshStandardMaterial({ color: '#2a7fc4', roughness: 0.25, metalness: 0.3 })); sea.rotation.x = -Math.PI / 2; sea.position.y = groundY - 0.3; ground.position.y = groundY + 0.02; ground.scale.set(0.35, 0.35, 1); sc.add(sea); disposables.push(sea.geometry, sea.material as THREE.Material) }

    // ---- cars ----
    const flameGeo = new THREE.ConeGeometry(0.22, 1.5, 7); flameGeo.rotateX(-Math.PI / 2); disposables.push(flameGeo)
    const cars = race.cars.map((c, i) => {
      const base = live.current.cosFor(c.e.id); const tint = live.current.tint?.(c.e.id)
      const cos = { ...defaultCosmetics(), ...base, ...(tint ? { accent: tint } : {}) }
      const b = buildCar(c.e.family, cos, { shadow: quality < 2 }); sc.add(b.group); disposables.push({ dispose: b.dispose })
      b.group.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = quality >= 2 })
      const fm = new THREE.MeshBasicMaterial({ color: '#7fd0ff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }); disposables.push(fm)
      const flame = new THREE.Mesh(flameGeo, fm); flame.position.set(0, 0.4, b.spec.hull[0][0] - 0.85); flame.visible = false; b.group.add(flame)
      let marker: THREE.Mesh | null = null
      if (c.e.isPlayer) { marker = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.8, 4), new THREE.MeshBasicMaterial({ color: '#ffc21a' })); marker.rotation.x = Math.PI; sc.add(marker); disposables.push(marker.geometry, marker.material as THREE.Material) }
      const col = (c.grid - 1) % 2
      return { c, b, g: b.group, flame, marker, lane: col ? 3.2 : -3.2, lat: col ? 3.2 : -3.2, prev: c.dist, cur: c.dist, lastD: c.dist, lastSpeed: 0, pitch: 0, roll: 0, heading: 0, spin: 0, idx: i }
    })
    const LANES = [-5.6, -1.9, 1.9, 5.6]
    const tmp = new THREE.Vector3()
    const player = cars.find(c => c.c.e.isPlayer) ?? cars[0]

    const place = (alpha: number, dt: number) => {
      const lapLen = race.lapLen
      const order = [...cars].sort((a, b) => b.cur - a.cur); const taken: { d: number; lane: number }[] = []
      for (const o of order) {
        const d = o.prev + (o.cur - o.prev) * alpha
        let target = o.lane
        // keep neighbours apart: if a nearby car already holds this lane, move to a free one
        const blocked = (l: number) => taken.some(t => Math.abs(t.d - d) < 7 && Math.abs(t.lane - l) < 2.5)
        if (race.time > 1 && blocked(target)) { const free = LANES.filter(l => !blocked(l)); if (free.length) target = free.reduce((a, b) => (Math.abs(b - o.lane) < Math.abs(a - o.lane) ? b : a)) }
        o.lat += (target - o.lat) * Math.min(1, dt * 3)
        taken.push({ d, lane: o.lat })
        const u = (((d % lapLen) + lapLen) % lapLen) / lapLen
        const pt = curve.getPointAt(u), tg = curve.getTangentAt(u)
        tmp.set(tg.z, 0, -tg.x).normalize()
        o.g.position.set(pt.x + tmp.x * o.lat, pt.y + 0.04, pt.z + tmp.z * o.lat)
        const heading = Math.atan2(tg.x, tg.z)
        // body motion: nose dips under braking, squats under power, leans into corners
        const accel = dt > 0 ? (o.c.speed - o.lastSpeed) / Math.max(dt, 0.016) : 0; o.lastSpeed = o.c.speed
        let dh = heading - o.heading; if (dh > Math.PI) dh -= 2 * Math.PI; if (dh < -Math.PI) dh += 2 * Math.PI; o.heading = heading
        const yawRate = dt > 0 ? dh / Math.max(dt, 0.016) : 0
        const reduced = live.current.reduced
        const wantPitch = reduced ? 0 : clamp(-accel * 0.0016, -0.035, 0.03), wantRoll = reduced ? 0 : clamp(yawRate * o.c.speed * 0.0016, -0.05, 0.05)
        o.pitch += (wantPitch - o.pitch) * Math.min(1, dt * 4); o.roll += (wantRoll - o.roll) * Math.min(1, dt * 4)
        o.g.rotation.order = 'YXZ'; o.g.rotation.y = heading; o.g.rotation.x = -Math.asin(clamp(tg.y, -1, 1)) + o.pitch; o.g.rotation.z = o.roll
        // wheels turn with the distance actually covered; brake lights glow when slowing; flame when boosting
        const moved = d - o.lastD; o.lastD = d; if (Math.abs(moved) < 60) for (const w of o.b.wheels) w.rotation.x += moved / o.b.wheelR
        o.b.tailMat.emissiveIntensity = accel < -3 ? 4 : 1.1
        const boosting = race.time < o.c.boostUntil && o.c.boostMul > 1 && !o.c.finished
        o.flame.visible = boosting; if (boosting) { const f = 0.8 + Math.random() * 0.5; o.flame.scale.set(f, f, 0.7 + Math.random() * 0.8) }
        if (o.marker) o.marker.position.set(o.g.position.x, o.g.position.y + 3.4 + Math.sin(performance.now() / 220) * 0.25, o.g.position.z)
      }
    }

    // ---- camera: pre-race fly-by during the countdown, then chase / top ----
    const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(); let camInit = false
    const want = new THREE.Vector3(), look = new THREE.Vector3(), fwd = new THREE.Vector3()
    const introPos = (p: number, out: THREE.Vector3, lk: THREE.Vector3) => {
      const pole = frameAt(0), mid = frameAt(-Math.min(60, race.cars.length * 3.5)), me = frameAt(player.c.dist)
      const A = pole.pt.clone().addScaledVector(pole.tg, 16).addScaledVector(pole.nm, 9).add(new THREE.Vector3(0, 3.2, 0)) // low, in front of the grid
      const B = mid.pt.clone().addScaledVector(mid.nm, -16).add(new THREE.Vector3(0, 12, 0)) // high, beside the grid
      const C = me.pt.clone().addScaledVector(me.tg, -11).addScaledVector(me.nm, player.lat).add(new THREE.Vector3(0, 4.6, 0)) // behind my car
      const lA = pole.pt.clone().addScaledVector(pole.tg, -4).add(new THREE.Vector3(0, 1, 0)), lB = mid.pt.clone().add(new THREE.Vector3(0, 1, 0)), lC = me.pt.clone().addScaledVector(me.tg, 9).add(new THREE.Vector3(0, 1, 0))
      if (p < 0.5) { const e = ease(p / 0.5); out.copy(A).lerp(B, e); lk.copy(lA).lerp(lB, e) } else { const e = ease((p - 0.5) / 0.5); out.copy(B).lerp(C, e); lk.copy(lB).lerp(lC, e) }
    }
    const updateCam = (dt: number) => {
      const mode = live.current.cam
      const g = player.g; fwd.set(0, 0, 1).applyEuler(g.rotation)
      const intro = isCountdown(race) && !live.current.reduced
      if (intro) { introPos(1 - race.countdown / 6, want, look); camPos.copy(want); camLook.copy(look); camInit = true }
      else {
        if (mode === 'chase') { want.copy(g.position).addScaledVector(fwd, -11).add(new THREE.Vector3(0, 4.6, 0)); look.copy(g.position).addScaledVector(fwd, 9).add(new THREE.Vector3(0, 1, 0)) }
        else { want.copy(g.position).addScaledVector(fwd, -26).add(new THREE.Vector3(0, 46, 0)); look.copy(g.position).addScaledVector(fwd, 8) }
        if (!camInit) { camPos.copy(want); camLook.copy(look); camInit = true }
        const f = 1 - Math.pow(0.0015, dt); camPos.lerp(want, f); camLook.lerp(look, f)
      }
      cam.position.copy(camPos); cam.lookAt(camLook)
      const w = el.clientWidth || 300, h = el.clientHeight || 400; const baseFov = w / h < 0.8 ? 68 : 54
      const boost = !live.current.reduced && race.time < player.c.boostUntil && player.c.boostMul > 1 ? 7 : 0
      cam.fov += (baseFov + boost + (player.c.speed - 45) * 0.1 - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix()
    }
    const resize = () => { const w = el.clientWidth || 300, h = el.clientHeight || 400; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 0.8 ? 68 : 54; cam.updateProjectionMatrix() }
    const ro = new ResizeObserver(resize); ro.observe(el); resize()

    let raf = 0, last = performance.now(), acc = 0, hud = 0, alive = true, slow = 0, fast = 0, trailT = 0
    for (const o of cars) { o.prev = o.cur = o.c.dist }
    place(1, 0)
    const tick = (t: number) => {
      if (!alive) return; raf = requestAnimationFrame(tick)
      const dt = Math.min(0.1, (t - last) / 1000); last = t
      const L = live.current
      if (!L.paused && !isDone(race)) {
        acc += dt * L.speed
        let guard = 0
        while (acc >= DT && guard++ < 12 && !isDone(race)) {
          for (const o of cars) { o.prev = o.cur }
          race.step(); acc -= DT
          for (const o of cars) { o.cur = o.c.dist }
        }
        if (isCountdown(race)) for (const o of cars) { o.prev = o.cur = o.c.dist }
      }
      const alpha = Math.min(1, acc / DT)
      place(isDone(race) ? 1 : alpha, dt)
      // start lights follow the sim
      const lit = race.lights; lamps.forEach((m, i) => { m.emissiveIntensity = i < lit ? 3.2 : 0 })
      // flowing light trails
      if (!L.reduced && !L.paused) { trailT += dt * (track.id === 'optimum' ? 0.55 : 0.3); for (const m of trailMats) m.map!.offset.y = -trailT }
      updateCam(dt)
      if (renderer.shadowMap.enabled) { const pp = player.g.position; sun.target.position.copy(pp); sun.position.set(pp.x + 60, pp.y + 90, pp.z + 30) }
      renderer.render(sc, cam)
      // adaptive quality: step down if the device cannot keep up
      if (dt > 0.034) { slow += dt; fast = 0 } else { fast += dt; if (fast > 1) slow = Math.max(0, slow - dt) }
      if (slow > 2.5 && quality > 0) { quality--; slow = 0; renderer.shadowMap.enabled = quality >= 2; sun.castShadow = quality >= 2; setRatio(); resize() }
      hud += dt; if (hud > 0.12) { hud = 0; L.onFrame(race) }
      L.onTick?.(race, dt)
    }
    raf = requestAnimationFrame(tick)
    return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); disposables.forEach(d => d.dispose()); renderer.dispose(); el.removeChild(renderer.domElement) }
    // the race object identity is the lifetime of this scene
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.race])

  return <div ref={host} style={{ width: '100%', height: '100%', position: 'absolute', inset: 0 }} />
}
