import { useState } from 'react'
import { actions, activeCar, useGame } from '../state/store'
import { TRACKS, type Track } from '../data/tracks'
import { STAT_KEYS, STAT_LABEL } from '../data/cars'
import { derivedStats } from '../game/garage'
import { PATHS } from '../three/trackPaths'
import { useNav } from './nav'
import { fmt, Modal, money } from './ui'
import { CURRENCY } from '../data/economy'

function TrackMap({ t, size = 110 }: { t: Track; size?: number }) {
  const pts = PATHS[t.id]; const xs = pts.map(p => p[0]), zs = pts.map(p => p[2]); const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs)
  const s = 86 / Math.max(maxX - minX, maxZ - minZ); const X = (x: number) => 7 + (x - minX) * s + (86 - (maxX - minX) * s) / 2, Z = (z: number) => 7 + (z - minZ) * s + (86 - (maxZ - minZ) * s) / 2
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Z(p[2]).toFixed(1)}`).join('') + 'Z'
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <rect width="100" height="100" rx="14" fill={t.colors.ground} /><path d={d} fill="none" stroke={t.colors.road} strokeWidth="7" strokeLinejoin="round" /><path d={d} fill="none" stroke={t.colors.accent} strokeWidth="1.4" strokeDasharray="3 3" strokeLinejoin="round" />
      <circle cx={X(pts[0][0])} cy={Z(pts[0][2])} r="3.4" fill="#fff" />
    </svg>
  )
}
export function fit(statsOf: ReturnType<typeof derivedStats>, t: Track): number {
  const avg = STAT_KEYS.reduce((a, k) => a + statsOf[k], 0) / STAT_KEYS.length
  return t.favors.reduce((a, k) => a + statsOf[k], 0) / t.favors.length - avg
}

export function Races() {
  const g = useGame(); const { trackId, setTrackId, quickRace } = useNav(); const car = activeCar(g); const st = derivedStats(car)
  const [tab, setTab] = useState<'select' | 'shop'>('select'); const [buy, setBuy] = useState<Track | null>(null); const [err, setErr] = useState('')
  const Card = ({ t, shop }: { t: Track; shop?: boolean }) => {
    const owned = g.ownedTracks.includes(t.id); const f = fit(st, t); const locked = g.level < t.unlockLevel
    return (
      <div className="panel" style={{ borderColor: !shop && trackId === t.id ? 'var(--yellow)' : undefined }}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <TrackMap t={t} />
          <div className="grow stack" style={{ gap: 6 }}>
            <div className="row between"><h3>{t.name}</h3><span aria-label={`Difficulty ${t.difficulty} of 3`} style={{ color: 'var(--yellow)' }}>{'★'.repeat(t.difficulty)}<span style={{ opacity: .25 }}>{'★'.repeat(3 - t.difficulty)}</span></span></div>
            <div className="sub">{t.theme} · {t.laps} laps · {t.lengthKm} km</div>
            <div className="muted-note">{t.traits}</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{t.favors.map(k => <span className="chip" key={k}>{STAT_LABEL[k]}</span>)}{owned && f >= 1.5 && <span className="chip g">Good fit for {car ? 'your car' : ''}</span>}</div>
          </div>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          {shop ? (owned ? <span className="chip g">✓ Owned</span> : <>
            <div className="grow"><b>{money(t.price)}</b>{locked && <div className="sub">Reach level {t.unlockLevel} to unlock</div>}</div>
            <button className="btn primary sm" disabled={locked} onClick={() => { setErr(''); setBuy(t) }}>{locked ? `Level ${t.unlockLevel}` : 'Unlock'}</button></>)
            : owned ? <>
              <button className="btn ghost grow" aria-pressed={trackId === t.id} onClick={() => setTrackId(t.id)}>{trackId === t.id ? '✓ Selected' : 'Select'}</button>
              <button className="btn primary grow" onClick={() => { setTrackId(t.id); setTimeout(quickRace, 0) }}>Race here</button></>
              : <button className="btn blue block" onClick={() => setTab('shop')}>🔒 Unlock in shop · {money(t.price)}</button>}
        </div>
      </div>
    )
  }
  return (
    <div className="pad stack">
      <div className="row between"><h1>Races</h1><span className="chip y">Selected: {TRACKS.find(t => t.id === trackId)?.name}</span></div>
      <div className="seg" role="tablist"><button role="tab" aria-pressed={tab === 'select'} onClick={() => setTab('select')}>Select track</button><button role="tab" aria-pressed={tab === 'shop'} onClick={() => setTab('shop')}>Track shop</button></div>
      <div className="list">{TRACKS.map(t => <Card key={t.id} t={t} shop={tab === 'shop'} />)}</div>
      {tab === 'shop' && <div className="muted-note">Tracks you buy are yours for good. Unlock more by earning {CURRENCY.name} in races, quests and achievements.</div>}
      {buy && (
        <Modal onClose={() => setBuy(null)} center>
          <h2>Unlock {buy.name}?</h2><p className="sub">{buy.traits}</p>
          <div className="kv"><span>Price</span><b>{money(buy.price)}</b></div><div className="kv"><span>Your {CURRENCY.name}</span><b>{money(g.credits)}</b></div>
          <div className="err" role="alert">{err}</div>
          <div className="row"><button className="btn ghost grow" onClick={() => setBuy(null)}>Cancel</button><button className="btn primary grow" onClick={() => { const r = actions.buyTrack(buy.id); if (r.ok) { setBuy(null); setTrackId(buy.id) } else setErr(r.error) }}>Confirm</button></div>
        </Modal>
      )}
    </div>
  )
}
