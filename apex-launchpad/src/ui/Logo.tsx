import { useEffect, useState } from 'react'
import { peanutPath, peanutPoints } from '../game/logo'

/** The Optimum mark as a metallic-silver ring: one closed loop, two lobes, pinched waist, hollow centre (not an infinity sign). */
export function OptimumLogo({ size = 96, glow = false }: { size?: number; glow?: boolean }) {
  const d = peanutPath(160, 46, 60, 52)
  return (
    <svg width={size} height={size * 0.88} viewBox="0 0 120 104" role="img" aria-label="Optimum logo" style={glow ? { filter: 'drop-shadow(0 0 10px rgba(200,210,235,.55))' } : undefined}>
      <defs><linearGradient id="og-silver" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f4f6fa" /><stop offset=".35" stopColor="#9aa3b4" /><stop offset=".6" stopColor="#e9edf4" /><stop offset="1" stopColor="#7b8496" /></linearGradient></defs>
      <path d={d} fill="none" stroke="url(#og-silver)" strokeWidth="13" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="1.5" transform="translate(0 -3)" />
    </svg>
  )
}

/** Loading screen: the logo as a circuit with small cars chasing glowing trails around it. */
export function Splash({ onDone, minMs = 1800 }: { onDone: () => void; minMs?: number }) {
  const [p, setP] = useState(0)
  useEffect(() => {
    const t0 = performance.now(); let raf = 0
    const tick = () => { const k = Math.min(1, (performance.now() - t0) / minMs); setP(k); if (k < 1) raf = requestAnimationFrame(tick); else setTimeout(onDone, 150) }
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf)
  }, [minMs, onDone])
  const d = peanutPath(160, 70, 100, 80)
  const cars = [{ c: '#e8ecf5', dur: 3.2, off: 0 }, { c: '#5aa9ff', dur: 3.2, off: -1.07 }, { c: '#ff7a3d', dur: 3.2, off: -2.13 }]
  return (
    <div role="status" aria-label="Loading" style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'grid', placeItems: 'center', background: 'radial-gradient(circle at 50% 40%,#1b2236,#07090f 70%)', color: '#fff' }}>
      <div style={{ textAlign: 'center', width: 'min(86vw,420px)' }}>
        <svg viewBox="0 0 200 160" width="100%" aria-hidden>
          <path id="splash-track" d={d} fill="none" stroke="#2a3246" strokeWidth="10" strokeLinejoin="round" />
          <path d={d} fill="none" stroke="#505a72" strokeWidth="1" strokeDasharray="3 5" strokeLinejoin="round" />
          {cars.map((c, i) => (<g key={i}>
            <circle r="9" fill={c.c} opacity=".18"><animateMotion dur={`${c.dur}s`} begin={`${c.off}s`} repeatCount="indefinite" rotate="auto"><mpath href="#splash-track" /></animateMotion></circle>
            <rect x="-5" y="-2.4" width="10" height="4.8" rx="2" fill={c.c}><animateMotion dur={`${c.dur}s`} begin={`${c.off}s`} repeatCount="indefinite" rotate="auto"><mpath href="#splash-track" /></animateMotion></rect>
          </g>))}
          <path d={d} fill="none" stroke="url(#og-silver2)" strokeWidth="3" strokeDasharray="40 260" strokeLinecap="round" opacity=".9"><animate attributeName="stroke-dashoffset" from="0" to="-300" dur="3.2s" repeatCount="indefinite" /></path>
          <defs><linearGradient id="og-silver2"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#7fb6ff" /></linearGradient></defs>
        </svg>
        <div style={{ letterSpacing: '.35em', fontSize: 22, fontWeight: 800, marginTop: -6 }}>OPTIMUM RACING</div>
        <div style={{ letterSpacing: '.3em', fontSize: 11, opacity: .7, marginTop: 4 }}>SPEED IS MONEY</div>
        <div style={{ height: 4, background: '#1c2336', borderRadius: 4, overflow: 'hidden', marginTop: 18 }}><i style={{ display: 'block', height: '100%', width: `${p * 100}%`, background: 'linear-gradient(90deg,#9aa3b4,#fff)' }} /></div>
      </div>
    </div>
  )
}
export const logoPoints = peanutPoints
