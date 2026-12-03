import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { buildCar, type BuiltCar } from './carBuilder'
import type { BodyFamily } from '../data/cars'
import type { Cosmetics } from '../game/garage'

interface Props { family: BodyFamily; cos: Cosmetics; scene?: 'garage' | 'card'; interactive?: boolean; autoRotate?: boolean; className?: string; reduced?: boolean }

function signTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d')!
  g.clearRect(0, 0, 512, 256)
  // checkered-flag mark (original) + wordmark
  const o = '#ff8a3d'; for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2 === 0) { g.fillStyle = o; g.save(); g.translate(60 + x * 34 + y * 12, 40 + y * 30); g.transform(1, 0, -0.3, 1, 0, 0); g.fillRect(0, 0, 32, 28); g.restore() }
  g.fillStyle = 'rgba(214,208,240,.9)'; g.font = 'italic 900 46px system-ui, sans-serif'; g.fillText('OPTIMUM RACING', 28, 198)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}

export function CarStage({ family, cos, scene = 'garage', interactive = true, autoRotate = true, className, reduced }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<{ set(f: BodyFamily, c: Cosmetics): void } | null>(null)

  useEffect(() => {
    const el = host.current!; let disposed = false
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: scene === 'card', powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); el.appendChild(renderer.domElement)
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none'
    const sc = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 200)
    if (scene === 'garage') { sc.background = new THREE.Color('#262a52'); sc.fog = new THREE.Fog('#262a52', 18, 40) }
    sc.add(new THREE.HemisphereLight('#cfd6ff', '#3a3566', 1.25))
    const key = new THREE.DirectionalLight('#fff4e0', 2.4); key.position.set(5, 7, 6); sc.add(key)
    const rim = new THREE.DirectionalLight('#7aa8ff', 1.1); rim.position.set(-6, 3, -5); sc.add(rim)
    const warm = new THREE.PointLight('#ff9a4d', 40, 14); warm.position.set(-5, 3, 2); sc.add(warm)

    // podium: turntable disc with glowing edge ring
    const podium = new THREE.Group()
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.5, 0.18, 40), new THREE.MeshStandardMaterial({ color: '#3a3f6b', roughness: 0.6, metalness: 0.2, flatShading: true }))
    disc.position.y = -0.1; podium.add(disc)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.05, 6, 48), new THREE.MeshStandardMaterial({ color: '#ffb64a', emissive: '#ff9a2a', emissiveIntensity: 1.6 }))
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.02; podium.add(ring)
    sc.add(podium)

    if (scene === 'garage') {
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#2c3060', roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.2; sc.add(floor)
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), new THREE.MeshStandardMaterial({ color: '#3a3d70', roughness: 1 })); wall.position.set(0, 6, -9); sc.add(wall)
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.5), new THREE.MeshBasicMaterial({ map: signTexture(), transparent: true })); sign.position.set(-2.2, 4.6, -8.9); sc.add(sign)
      // window onto a low-poly skyline (right side)
      const win = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), new THREE.MeshBasicMaterial({ color: '#8fb3e8' })); win.position.set(8.5, 4, -8.8); sc.add(win)
      const rng = (i: number) => { const x = Math.sin(i * 91.7) * 43758.5453; return x - Math.floor(x) }
      for (let i = 0; i < 9; i++) { const h = 1.2 + rng(i) * 3.2, w = 0.8 + rng(i + 9) * 0.7; const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.6), new THREE.MeshStandardMaterial({ color: i % 3 ? '#4d5a8f' : '#6b7bb5', flatShading: true })); b.position.set(4.4 + i * 0.95, 1.2 + h / 2, -8.5); sc.add(b) }
      // shelving + tire stacks (props)
      for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.35, 10), new THREE.MeshStandardMaterial({ color: '#1b1d2e', flatShading: true })); t.position.set(-6.6, -0.02 + i * 0.36, -7.4); sc.add(t) }
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(3, 3.6, 0.7), new THREE.MeshStandardMaterial({ color: '#5a4a3a', flatShading: true })); shelf.position.set(-9.5, 1.7, -8.2); sc.add(shelf)
      for (let i = 0; i < 6; i++) { const cr = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.5), new THREE.MeshStandardMaterial({ color: ['#c78b4a', '#7e8fb8', '#d6b25c'][i % 3], flatShading: true })); cr.position.set(-10.4 + (i % 3) * 0.95, 0.5 + Math.floor(i / 3) * 1.4, -8.0); sc.add(cr) }
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(6, 0.08, 0.3), new THREE.MeshBasicMaterial({ color: '#ffffff' })); lamp.position.set(2, 7.4, -3); lamp.rotation.z = 0.06; sc.add(lamp)
    }

    let built: BuiltCar | null = null; const holder = new THREE.Group(); sc.add(holder)
    const scale = scene === 'garage' ? 1.05 : 1
    api.current = { set(f, c) { if (built) { holder.remove(built.group); built.dispose() } built = buildCar(f, c, { shadow: true }); built.group.scale.setScalar(scale); holder.add(built.group) } }
    api.current.set(family, cos)

    // orbit: horizontal drag rotates, pinch/wheel zooms. Resumes auto-rotation after a pause.
    let yaw = -0.7, pitch = 0.2, dist = scene === 'garage' ? 11.5 : 9.5, idle = 0, drag = false, lx = 0, ly = 0
    const pts = new Map<number, { x: number; y: number }>(); let pinch = 0
    const down = (e: PointerEvent) => { if (!interactive) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = true; lx = e.clientX; ly = e.clientY; idle = 0; (e.target as Element).setPointerCapture?.(e.pointerId) }
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) dist = Math.min(18, Math.max(6, dist * (pinch / d))); pinch = d; return }
      if (drag) { yaw -= (e.clientX - lx) * 0.012; pitch = Math.min(0.9, Math.max(0.02, pitch + (e.clientY - ly) * 0.006)); lx = e.clientX; ly = e.clientY }
    }
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); pinch = 0; if (!pts.size) drag = false }
    const wheel = (e: WheelEvent) => { if (!interactive) return; e.preventDefault(); dist = Math.min(18, Math.max(6, dist + e.deltaY * 0.01)); idle = 0 }
    const dbl = () => { yaw = -0.7; pitch = 0.2; dist = scene === 'garage' ? 11.5 : 9.5 }
    const cv = renderer.domElement
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('wheel', wheel, { passive: false }); cv.addEventListener('dblclick', dbl)

    const resize = () => { const w = el.clientWidth || 300, h = el.clientHeight || 300; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 0.9 ? 44 : 34; cam.updateProjectionMatrix() }
    const ro = new ResizeObserver(resize); ro.observe(el); resize()
    let raf = 0, last = performance.now(), vis = true
    const io = new IntersectionObserver(es => { vis = es[0].isIntersecting }); io.observe(el)
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick); if (disposed || !vis) { last = t; return }
      const dt = Math.min(0.05, (t - last) / 1000); last = t; idle += dt
      if (autoRotate && !reduced && !drag && idle > 1.2) yaw += dt * 0.35
      cam.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + 1.1, Math.cos(yaw) * Math.cos(pitch) * dist)
      cam.lookAt(0, 0.7, 0); ring.material.emissiveIntensity = 1.4 + Math.sin(t / 500) * 0.4
      renderer.render(sc, cam)
    }
    raf = requestAnimationFrame(tick)
    return () => { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); cv.removeEventListener('wheel', wheel); cv.removeEventListener('dblclick', dbl); built?.dispose(); renderer.dispose(); el.removeChild(cv) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, interactive, autoRotate, reduced])

  useEffect(() => { api.current?.set(family, cos) }, [family, JSON.stringify(cos)]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={host} className={className} style={{ width: '100%', height: '100%' }} />
}
