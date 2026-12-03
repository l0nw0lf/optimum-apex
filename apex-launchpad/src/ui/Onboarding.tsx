import { OptimumLogo } from './Logo'
import { useRef, useState } from 'react'
import { actions } from '../state/store'
import { CARS } from '../data/cars'
import { defaultCosmetics } from '../game/garage'
import { CarStage } from '../three/CarStage'
import { Stat6, fmt } from './ui'
import { CURRENCY, ECON } from '../data/economy'
import { useNav } from './nav'
import { rating } from '../data/cars'

const AVATARS = ['😎', '🦊', '🐺', '🤖', '👾', '🦁', '🐲', '🚀']
const STARTERS = CARS.filter(c => c.isStarter)

export function Onboarding() {
  const { go } = useNav()
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [mode, setMode] = useState<'guest' | 'demo'>('guest')
  const [name, setName] = useState(''); const [avatar, setAvatar] = useState('😎'); const [err, setErr] = useState('')
  const [pick, setPick] = useState<string>(''); const strip = useRef<HTMLDivElement>(null); const [idx, setIdx] = useState(0)

  const finish = (starter: string | 'random') => {
    const r = actions.createProfile(name || 'Racer', avatar, mode, starter)
    if (!r.ok) { setErr(r.error); return }
    go('home')
  }

  if (step === 0) return (
    <div className="pad stack" style={{ minHeight: '100%', justifyContent: 'center', background: 'radial-gradient(circle at 50% 0,#2b3070,#14162b 60%)' }}>
      <div style={{ textAlign: 'center' }}>
        <OptimumLogo size={92} glow />
        <h1 style={{ fontSize: 34, letterSpacing: '.18em' }}>OPTIMUM RACING</h1>
        <div className="sub" style={{ letterSpacing: '.3em' }}>SPEED IS MONEY</div>
      </div>
      <div style={{ height: 230, borderRadius: 20, overflow: 'hidden', background: 'radial-gradient(circle at 50% 80%,#3b4186,#1b1e3a)' }}><CarStage family="coupe" cos={defaultCosmetics()} scene="card" interactive={false} /></div>
      <div className="seg" role="group" aria-label="Account type"><button aria-pressed={mode === 'guest'} onClick={() => setMode('guest')}>Play as guest</button><button aria-pressed={mode === 'demo'} onClick={() => setMode('demo')}>Demo profile</button></div>
      <div className="banner">{mode === 'guest' ? 'Guest mode: jump straight in. Your progress is saved on this device only.' : 'Demo profile: pick a name and avatar. This is a local demo account with no password and no online sign-in. Progress stays on this device.'}</div>
      <button className="btn primary big block" onClick={() => setStep(1)}>Start</button>
    </div>
  )

  if (step === 1) return (
    <div className="pad stack">
      <h1>Your driver</h1>
      <div className="field"><label htmlFor="nm">Display name</label><input id="nm" className="input" maxLength={16} value={name} placeholder={mode === 'guest' ? 'Racer' + Math.floor(Math.random() * 90 + 10) : 'Your name'} onChange={e => { setName(e.target.value); setErr('') }} /></div>
      <div className="field"><label>Avatar</label><div className="row" style={{ flexWrap: 'wrap' }}>{AVATARS.map(a => <button key={a} className="avatar" style={{ width: 52, height: 52, fontSize: 28, outline: a === avatar ? '3px solid var(--yellow)' : 'none' }} aria-pressed={a === avatar} aria-label={`Avatar ${a}`} onClick={() => setAvatar(a)}>{a}</button>)}</div></div>
      <div className="err" role="alert">{err}</div>
      <div className="row"><button className="btn ghost" onClick={() => setStep(0)}>Back</button><button className="btn primary grow" onClick={() => { if (!name.trim()) setName('Racer' + Math.floor(Math.random() * 90 + 10)); if (name.trim().length === 1) { setErr('Use at least 2 characters'); return } setStep(2) }}>Choose your starter</button></div>
    </div>
  )

  return (
    <div className="pad stack">
      <div><h1>Choose your starter</h1><div className="sub">Four different cars. Every one is free and starts at Car Rating 250, so pick the one you like. Swipe to compare.</div></div>
      <div className="cards" ref={strip} onScroll={e => { const el = e.currentTarget; setIdx(Math.round(el.scrollLeft / (el.scrollWidth / STARTERS.length))) }}>
        {STARTERS.map(c => (
          <div key={c.id} className="starter" aria-pressed={pick === c.id}>
            <div className="view"><CarStage family={c.family} cos={defaultCosmetics()} scene="card" autoRotate interactive={false} /></div>
            <div className="row between"><div><h3>{c.name}</h3><div className="sub">{c.blurb}</div></div><span className="chip y">Rating {rating(c.base)}</span></div>
            <div className="muted-note">{c.character}</div>
            <Stat6 stats={c.base} />
            <button className="btn primary block" onClick={() => { setPick(c.id); finish(c.id) }}>Pick {c.name}</button>
          </div>
        ))}
      </div>
      <div className="dots" aria-hidden>{STARTERS.map((_, i) => <i key={i} className={i === idx ? 'on' : ''} />)}</div>
      <button className="btn blue block" onClick={() => finish('random')}>🎲 Surprise me</button>
      <div className="muted-note" style={{ textAlign: 'center' }}>You also get {fmt(ECON.startBalance)} {CURRENCY.name}. You can swap your starter once for free before your first race.</div>
      <div className="err" role="alert">{err}</div>
      <button className="btn ghost sm" onClick={() => setStep(1)}>← Back</button>
    </div>
  )
}
