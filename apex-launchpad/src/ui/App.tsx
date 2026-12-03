import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import './styles.css'
import { actions, activeCar, getState, questsClaimable, useGame, useToasts } from '../state/store'
import { xpForLevel } from '../data/progress'
import { CURRENCY } from '../data/economy'
import { Nav, type NavCtx, type RaceResult, type RaceSetup, type Screen } from './nav'
import { fmt } from './ui'
const Onboarding = lazy(() => import('./Onboarding').then(m => ({ default: m.Onboarding })))
const Home = lazy(() => import('./Home').then(m => ({ default: m.Home })))
const Garage = lazy(() => import('./Garage').then(m => ({ default: m.Garage })))
const Races = lazy(() => import('./Races').then(m => ({ default: m.Races })))
const Events = lazy(() => import('./Events').then(m => ({ default: m.Events })))
const Lobby = lazy(() => import('./Lobby').then(m => ({ default: m.Lobby })))
const RaceScreen = lazy(() => import('./RaceScreen').then(m => ({ default: m.RaceScreen })))
const Results = lazy(() => import('./Results').then(m => ({ default: m.Results })))
const Ranks = lazy(() => import('./Ranks').then(m => ({ default: m.Ranks })))
const Profile = lazy(() => import('./Profile').then(m => ({ default: m.Profile })))
const Rewards = lazy(() => import('./Rewards').then(m => ({ default: m.Rewards })))
const Settings = lazy(() => import('./Settings').then(m => ({ default: m.Settings })))
const Console = lazy(() => import('./Console').then(m => ({ default: m.Console })))
const Hub = lazy(() => import('./Hub').then(m => ({ default: m.Hub })))
import { Splash } from './Logo'
import { sfx, setVolumes, unlockAudio, music } from '../game/audio'
import { humanFrom, makeBot } from '../game/rooms'

const NAV: { s: Screen; ic: string; label: string }[] = [
  { s: 'home', ic: '🏠', label: 'Home' }, { s: 'garage', ic: '🚗', label: 'Garage' }, { s: 'races', ic: '🏁', label: 'Races' }, { s: 'events', ic: '👥', label: 'Events' }, { s: 'console', ic: '📟', label: 'Console' }, { s: 'ranks', ic: '🏆', label: 'Ranks' },
]
const TOPLESS: Screen[] = ['onboarding', 'race']
const NONAV: Screen[] = ['onboarding', 'race', 'lobby']

export function App() {
  const g = useGame(); const toasts = useToasts()
  const [screen, setScreen] = useState<Screen>(g.profile ? 'home' : 'onboarding')
  const [lobbyCode, setLobbyCode] = useState<string | null>(null)
  const [setup, setSetup] = useState<RaceSetup | null>(null)
  const [result, setResultState] = useState<RaceResult | null>(null)
  const [trackId, setTrackIdState] = useState(() => { try { return localStorage.getItem('apex-track') ?? 'city' } catch { return 'city' } })
  const [splash, setSplash] = useState(true)
  const go = useCallback((s: Screen) => setScreen(s), [])
  const setTrackId = useCallback((t: string) => { setTrackIdState(t); try { localStorage.setItem('apex-track', t) } catch { /* ignore */ } }, [])

  useEffect(() => { if (!g.profile && screen !== 'onboarding') setScreen('onboarding') }, [g.profile, screen])
  useEffect(() => { actions.refreshQuests() }, [])
  useEffect(() => { setVolumes({ master: g.settings.sound, music: g.settings.music, sfx: g.settings.sfx }) }, [g.settings.sound, g.settings.music, g.settings.sfx])
  // menu sounds + menu music (starts after the first tap, as browsers require)
  useEffect(() => {
    const h = (e: Event) => { unlockAudio(); const b = (e.target as HTMLElement).closest('button'); if (b && !b.disabled) sfx.click() }
    document.addEventListener('click', h, true); return () => document.removeEventListener('click', h, true)
  }, [])
  useEffect(() => { const inRace = (screen as string) === 'race'; if (inRace) return; const t = () => music.start('menu'); document.addEventListener('pointerdown', t, { once: true }); music.start('menu'); return () => document.removeEventListener('pointerdown', t) }, [screen])
  useEffect(() => { document.documentElement.classList.toggle('reduced', g.settings.reducedMotion) }, [g.settings.reducedMotion])

  const ctx: NavCtx = useMemo(() => ({
    screen, go, lobbyCode, setLobbyCode, setup, result, trackId, setTrackId,
    startRace: s => { setSetup(s); setScreen('race') },
    setResult: r => { setResultState(r); setScreen('results') },
    quickRace: () => {
      const s = getState()
      const car = activeCar(s); const me = humanFrom(s.profile!.playerId, s.profile!.name, car); me.ready = true
      const owned = s.ownedTracks.includes(trackId) ? trackId : 'city'
      const seed = (Math.random() * 2 ** 31) >>> 0
      const bots = Array.from({ length: 9 }, (_, i) => { const b = makeBot(seed % 5000 + i * 17, me.rating); b.name = b.name + (i > 5 ? i : ''); return b })
      const names = new Set<string>(); for (const b of bots) { while (names.has(b.name)) b.name += '7'; names.add(b.name) }
      setSetup({ code: null, trackId: owned, laps: 3, participants: [me, ...bots], seed, teamMode: false, autoBalance: true, title: 'Quick Race', isHost: true }); setScreen('race')
    },
  }), [screen, go, lobbyCode, setup, result, trackId, setTrackId])

    const showTop = !TOPLESS.includes(screen) && g.profile
  const showNav = !NONAV.includes(screen) && g.profile

  return (
    <Nav.Provider value={ctx}>
      <div className="app">
        {showTop && (
          <header className="topbar">
            <button className="who" onClick={() => go('profile')} aria-label="Open profile">
              <div className="avatar" aria-hidden>{g.profile!.avatar}</div>
              <div className="grow"><div className="nm">{g.profile!.name}</div><div className="lv">Lv. {g.level}</div><div className="xp" title={`${g.xp} / ${xpForLevel(g.level)} XP`}><i style={{ width: `${(g.xp / xpForLevel(g.level)) * 100}%` }} /></div></div>
            </button>
            <div className="pill" aria-label={`${g.credits} ${CURRENCY.name}`}><span aria-hidden>{CURRENCY.icon}</span><b>{fmt(g.credits)}</b><button className="plus" aria-label={`Earn more ${CURRENCY.name}`} onClick={() => go('rewards')}>+{questsClaimable(g) && <i className="dot" />}</button></div>
            <button className="icon-btn" onClick={() => go('settings')} aria-label="Settings">⚙️</button>
          </header>
        )}
        {splash && <Splash onDone={() => setSplash(false)} />}
        <main className="screen" style={screen === 'race' ? { overflow: 'hidden' } : undefined}>
          <Suspense fallback={<div className="pad sub">Loading…</div>}>
          {screen === 'console' && <Console />}
          {screen === 'hub' && <Hub />}
          {screen === 'onboarding' && <Onboarding />}
          {screen === 'home' && <Home />}
          {screen === 'garage' && <Garage />}
          {screen === 'races' && <Races />}
          {screen === 'events' && <Events />}
          {screen === 'lobby' && <Lobby />}
          {screen === 'race' && setup && <RaceScreen key={setup.seed + setup.trackId} setup={setup} />}
          {screen === 'results' && result && <Results />}
          {screen === 'ranks' && <Ranks />}
          {screen === 'profile' && <Profile />}
          {screen === 'rewards' && <Rewards />}
          {screen === 'settings' && <Settings />}
          </Suspense>
        </main>
        {showNav && (
          <nav className="nav" aria-label="Main">
            {NAV.map(n => <button key={n.s} aria-current={screen === n.s ? 'page' : undefined} onClick={() => go(n.s)}><span className="ic" aria-hidden>{n.ic}</span>{n.label}</button>)}
          </nav>
        )}
        <div className="toasts" aria-live="polite">{toasts.map(t => <div className="toast" key={t.id}>{t.text}</div>)}</div>
      </div>
    </Nav.Provider>
  )
}
