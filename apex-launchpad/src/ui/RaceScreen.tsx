import { useCallback, useMemo, useRef, useState } from 'react'
import { Race, type Prompt, type RaceEvent } from '../game/sim'
import { entrantOf, TEAMS } from '../game/rooms'
import { RaceCanvas } from '../three/RaceCanvas'
import { trackById } from '../data/tracks'
import { actions, getState, useGame } from '../state/store'
import { useNav, type RaceSetup, type ResultRow } from './nav'
import { CarIcon } from './CarIcon'
import { sfx, engineStart, engineStop, engineUpdate, music, setVolumes, unlockAudio } from '../game/audio'
import { APPROACH_INFO, APPROACHES, type Approach } from '../game/encounter'
import { RULES } from '../game/sim'
import { useEffect } from 'react'
import { defaultCosmetics } from '../game/garage'
import { closeRoom } from '../game/rooms'

const contextPick = (r: Race): Approach => { const me = r.cars.find(c => c.e.isPlayer)!; const sg = r.segAt(Math.max(0, me.dist)); return sg === 'straight' || sg === 'climb' ? 'lunge' : sg === 'brake' ? 'dive' : 'line' }
const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
const fmtT = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`
interface Row { id: string; name: string; pos: number; family: string; paint: string; me: boolean; gap: number; trend: number; lap: number; team?: number; fin: boolean }
interface Snap { time: number; phase: string; countdown: number; rows: Row[]; events: RaceEvent[]; prompt: Prompt | null; myPos: number; field: number; lap: number; laps: number; energy: number; sec: number; lights: number; boostReady: boolean; boostCd: number; boosting: boolean; canChal: boolean; chalCd: number; tyre: number; damage: number; pitReq: boolean; canPit: boolean; sigOpen: boolean; sigLeft: number; sigTier: string; startPos: number }

export function RaceScreen({ setup }: { setup: RaceSetup }) {
  const g = useGame(); const { setResult, go } = useNav(); const track = trackById(setup.trackId); const pid = g.profile!.playerId
  const sound = g.settings.sound
  const parts = useMemo(() => setup.participants, [setup])
  const race = useMemo(() => {
    const ents = parts.map(p => ({ ...entrantOf(p), isPlayer: p.id === pid }))
    return new Race(ents, { seed: setup.seed, track, laps: setup.laps, catchUp: setup.autoBalance })
  }, [parts, pid, setup, track])
  const [speed, setSpeed] = useState(2); const [cam, setCam] = useState<'chase' | 'top'>('chase'); const [paused, setPaused] = useState(false)
  const [snap, setSnap] = useState<Snap | null>(null); const [showAll, setShowAll] = useState(false); const [done, setDone] = useState<null | number>(null)
  const used = useRef(false); const applied = useRef(false); const lastCount = useRef(4); const lastLap = useRef(0)
  const cosMap = useMemo(() => Object.fromEntries(parts.map(p => [p.id, p.cos])), [parts])
  const teamOf = useMemo(() => Object.fromEntries(parts.map(p => [p.id, p.team])), [parts])

  useEffect(() => { setVolumes({ master: g.settings.sound, music: g.settings.music, sfx: g.settings.sfx }) }, [g.settings.sound, g.settings.music, g.settings.sfx])
  useEffect(() => { unlockAudio(); engineStart(); music.start('race'); return () => { engineStop(); music.stop() } }, [])
  const evSeen = useRef(0); const lightSeen = useRef(0); const goPlayed = useRef(false)
  const act = useCallback((a: Parameters<Race['act']>[0]) => { const ok = race.act(a); if (ok) { used.current = true; if (a.k === 'boost') sfx.boost(); if (a.k === 'pit') sfx.pit(); if (a.k === 'challenge') sfx.challenge() } else sfx.error(); return ok }, [race])
  const onTick = useCallback((r: Race) => {
    const me = r.cars.find(c => c.e.isPlayer)!
    const rows = r.cars; void rows
    engineUpdate(me.speed, r.phase === 'racing' ? Math.min(1, me.speed / 85) : r.phase === 'countdown' ? 0.35 : 0, me.speed < 30 && r.phase === 'racing' ? 0.3 : 0, r.time < me.boostUntil ? 1 : 0)
    if (r.lights !== lightSeen.current) { if (r.lights > lightSeen.current && r.lights <= 5) sfx.countdown(); lightSeen.current = r.lights }
    if (r.phase === 'racing' && !goPlayed.current) { goPlayed.current = true; sfx.start() }
    const ev = r.events; for (let i = evSeen.current; i < ev.length; i++) { const e = ev[i]; const mine = e.text.includes(me.e.name)
      if (!mine) continue
      if (e.kind === 'lap') { if (me.lap >= r.laps) sfx.finalLap(); else sfx.lap() } else if (e.kind === 'pass') sfx.overtake(); else if (e.kind === 'signal') sfx.signal(); else if (e.kind === 'encounter') sfx.encounterWin(); else if (e.kind === 'pit') sfx.pit() }
    evSeen.current = ev.length
    music.setIntensity(me.lap >= r.laps ? 1 : 0.3)
  }, [])

  const finish = useCallback(() => {
    if (applied.current) return; applied.current = true
    const order = race.finishOrder
    const rows: ResultRow[] = order.map((c, i) => ({ id: c.e.id, name: c.e.name, family: c.e.family, carName: c.e.carName, paint: c.e.paint, rating: c.e.rating, team: teamOf[c.e.id], isPlayer: !!c.e.isPlayer, pos: i + 1, finishT: c.finishT, bestLap: c.bestLap }))
    const mine = rows.find(r => r.isPlayer)!
    let teamScores: number[] | null = null
    if (setup.teamMode) { teamScores = [0, 0]; rows.forEach(r => { if (r.team !== undefined) teamScores![r.team] += POINTS[r.pos - 1] ?? 0 }) }
    const myTeam = teamOf[pid]; const teamWon = !!teamScores && myTeam !== undefined && teamScores[myTeam] > teamScores[1 - myTeam]
    const rec = actions.applyRace({ trackId: setup.trackId, pos: mine.pos, field: rows.length, mode: setup.title, team: setup.teamMode, teamWon, usedChoice: used.current, tel: race.telemetry(pid) })
    if (setup.isHost && setup.code) closeRoom(setup.code)
    if (mine.pos <= 3) sfx.podium(); else sfx.finish(); if (mine.pos === 1) setTimeout(() => sfx.victory(), 700)
    setResult({ rows, pos: mine.pos, rec, fastest: race.fastestLap, teamScores, setup })
  }, [race, setup, pid, setResult, sound, teamOf])

  const onFrame = useCallback((r: Race) => {
    const me = r.cars.find(c => c.e.isPlayer)!; const order = [...r.cars].sort((a, b) => a.rank - b.rank)
    void lastCount; void lastLap
    const ahead = r.aheadOf(me); const sig = r.signal; const open = !!sig && r.time >= sig.opensAt && r.time <= sig.closesAt && sig.rt[me.e.id] === undefined
    const s: Snap = {
      time: r.time, phase: r.phase, countdown: r.countdown, sec: Math.ceil(r.countdown), myPos: me.rank, field: r.cars.length, lap: me.lap, laps: r.laps, energy: me.energy, lights: r.lights, boostReady: r.canBoost(me), boostCd: Math.max(0, me.boostReadyAt - r.time), boosting: r.time < me.boostUntil, canChal: !!ahead && r.canChallenge(me, ahead, RULES.challenge.manualRange), chalCd: Math.max(0, me.chalReadyAt - r.time), tyre: me.tyre, damage: me.damage, pitReq: me.pitRequest, canPit: r.phase === 'racing' && !me.pitRequest && me.lap < r.laps, sigOpen: open, sigLeft: sig ? Math.max(0, sig.closesAt - r.time) : 0, sigTier: r.lastSignal[me.e.id]?.tier ?? '', startPos: me.grid + 1, prompt: r.prompt ? { ...r.prompt } : null, events: r.events.slice(-5),
      rows: order.map(c => ({ id: c.e.id, name: c.e.name, pos: c.rank, family: c.e.family, paint: c.e.paint, me: !!c.e.isPlayer, gap: c.gapAhead, trend: c.trend, lap: c.lap, team: teamOf[c.e.id], fin: c.finished })),
    }
    setSnap(s)
    if (r.phase === 'finished' && done === null) { setDone(me.rank); setTimeout(finish, 1700) }
  }, [sound, done, finish, teamOf])

  const choose = (id: string) => { if (id !== 'hold') used.current = true; race.choose(id); id === 'hold' ? sfx.click() : sfx.confirm() }
  const [pick, setPick] = useState(false)
  const skip = () => { let n = 0; while (race.phase !== 'finished' && n++ < 20000) race.step() ; onFrame(race) }

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.repeat) return
      if (e.code === 'Space') { e.preventDefault(); const sg = race.signal; if (sg && race.time >= sg.opensAt && race.time <= sg.closesAt) act({ k: 'react' }); else act({ k: 'boost' }) }
      else if (e.key === 'c' || e.key === 'C') act({ k: 'challenge', approach: contextPick(race) })
      else if (e.key === 'p' || e.key === 'P') act({ k: 'pit' }) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [race, act])

  const s = snap; const me = s?.rows.find(r => r.me)
  const list = s ? (showAll ? s.rows : (() => { const top = s.rows.slice(0, 3); const idx = s.rows.findIndex(r => r.me); const near = s.rows.slice(Math.max(3, idx - 1), idx + 2); const last = s.rows.slice(-1); const set = new Map([...top, ...near, ...last].map(r => [r.id, r])); return [...set.values()].sort((a, b) => a.pos - b.pos) })()) : []
  const medal = (p: number) => (p === 1 ? '🥇' : p === 2 ? '🥈' : p === 3 ? '🥉' : p)

  return (
    <div className="race">
      <RaceCanvas race={race} track={track} cosFor={id => cosMap[id] ?? defaultCosmetics()} tint={id => (setup.teamMode && teamOf[id] !== undefined ? TEAMS[teamOf[id]!].color : undefined)} speed={speed} cam={cam} paused={paused} onFrame={onFrame} onTick={onTick} lowFx={g.settings.lowFx} reduced={g.settings.reducedMotion} />
      <div className="hud">
        <div className="hud-top">
          <div className="hud-card" style={{ minWidth: 96 }}>
            <div className="row" style={{ gap: 8 }}><div className="pos" aria-label={`Position ${s?.myPos ?? '-'} of ${s?.field ?? '-'}`}>{s?.myPos ?? '-'}</div><div><div style={{ fontSize: 12, color: 'var(--mut)' }}>of {s?.field ?? '-'}</div><div style={{ fontSize: 13 }}>Lap {Math.min(s?.lap ?? 1, s?.laps ?? 1)}/{s?.laps ?? '-'}</div></div></div>
            <div style={{ fontSize: 12, color: 'var(--mut)', marginTop: 4 }}>{track.name} · {fmtT(s?.time ?? 0)}</div>
            <div className="row" style={{ gap: 6, marginTop: 4 }}><span style={{ fontSize: 11 }}>⚡</span><div className="energy" aria-label={`Energy ${Math.round(s?.energy ?? 100)}%`}><i style={{ width: `${s?.energy ?? 100}%` }} /></div></div>
          </div>
          <div className="hud-card lb" aria-label="Live leaderboard">
            {list.map((r, i) => (<div key={r.id}>
              {i > 0 && list[i - 1].pos + 1 !== r.pos && <div style={{ textAlign: 'center', color: 'var(--mut)', fontSize: 10, lineHeight: .8 }}>⋯</div>}
              <div className={'r' + (r.me ? ' me' : '')}>
                <span>{medal(r.pos)}</span><CarIcon family={r.family as 'coupe'} color={r.paint} size={34} title={r.name} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: r.team !== undefined ? TEAMS[r.team].color : undefined }}>{r.name}</span>
                <span className="g"><i className={'tr ' + (r.trend > 0 ? 'u' : r.trend < 0 ? 'd' : '')} aria-hidden>{r.trend > 0 ? '▲' : r.trend < 0 ? '▼' : ''}</i>{r.fin ? '🏁' : r.pos === 1 ? 'Leader' : `+${r.gap.toFixed(1)}s`}</span>
              </div></div>))}
            <button className="btn ghost sm block" style={{ marginTop: 4, minHeight: 28, fontSize: 12 }} onClick={() => setShowAll(a => !a)}>{showAll ? 'Show less' : `Show all ${s?.field ?? ''}`}</button>
          </div>
        </div>

        <div className="stack" style={{ gap: 8 }}>
          {s?.prompt && s.phase === 'racing' && (
            <div className="prompt" role="alertdialog" aria-label={s.prompt.title}>
              <div className="row between"><b style={{ fontSize: 17 }}>{s.prompt.title}</b><span className="sub">{Math.max(0, Math.ceil(s.prompt.expiresAt - s.time))}s</span></div>
              <div className="sub">{s.prompt.detail}</div>
              <div className="timer"><i style={{ width: `${Math.max(0, ((s.prompt.expiresAt - s.time) / 6) * 100)}%` }} /></div>
              <div className="row" style={{ flexWrap: 'wrap' }}>{s.prompt.options.map(o => <button key={o.id} disabled={o.disabled} style={{ minWidth: 120, flex: '1 1 30%' }} className={'btn grow ' + (o.id === 'hold' ? 'ghost' : 'primary')} onClick={() => choose(o.id)}><span>{o.label}<span style={{ display: 'block', fontSize: 11, fontWeight: 600, opacity: .8 }}>{o.effect}</span></span></button>)}</div>
              <div className="muted-note" style={{ marginTop: 4 }}>No answer? "{s.prompt.options.find(o => o.id === s.prompt!.auto)?.label}" is chosen for you.</div>
            </div>)}
          {s?.phase === 'racing' && !s.prompt && (
            <div className="row" style={{ gap: 6 }} role="group" aria-label="Race controls">
              <button className={'btn grow ' + (s.boostReady ? 'primary' : 'ghost')} disabled={!s.boostReady} onClick={() => act({ k: 'boost' })} aria-label="Boost" title="Space">{s.boosting ? '⚡ BOOSTING' : s.boostCd > 0 ? `⚡ ${Math.ceil(s.boostCd)}s` : s.energy < RULES.boost.minEnergy ? '⚡ low energy' : '⚡ BOOST'}</button>
              <button className={'btn grow ' + (s.canChal ? 'blue' : 'ghost')} disabled={!s.canChal} onClick={() => setPick(p => !p)} aria-expanded={pick} aria-label="Challenge the car ahead" title="C">{s.chalCd > 0 ? `🏁 ${Math.ceil(s.chalCd)}s` : '🏁 Challenge'}</button>
              <button className={'btn ' + (s.pitReq ? 'green' : 'ghost')} disabled={!s.canPit} onClick={() => act({ k: 'pit' })} aria-label="Pit stop at the line" title="P">🔧 {s.pitReq ? 'Pit next' : `Tyres ${Math.round(s.tyre)}%`}</button>
            </div>)}
          {pick && s?.canChal && !s.prompt && <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{APPROACHES.map(a => <button key={a} className="btn grow sm" onClick={() => { act({ k: 'challenge', approach: a }); setPick(false) }}><span>{APPROACH_INFO[a].label}<span style={{ display: 'block', fontSize: 10, opacity: .8 }}>{APPROACH_INFO[a].effect}</span></span></button>)}</div>}
          <div className="ticker" aria-live="off">{s?.events.map((e, i) => <div key={e.t + e.text + i} className={e.kind}>{e.text}</div>)}</div>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div className="row" style={{ gap: 6 }}>
              {[1, 2, 4].map(v => <button key={v} className={'btn sm ' + (speed === v ? 'blue' : 'ghost')} aria-pressed={speed === v} onClick={() => setSpeed(v)}>{v}×</button>)}
              <button className="btn ghost sm" onClick={() => setCam(c => (c === 'chase' ? 'top' : 'chase'))} aria-label="Switch camera">🎥 {cam === 'chase' ? 'Chase' : 'High'}</button>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn ghost sm" onClick={() => setPaused(p => !p)} aria-pressed={paused}>{paused ? '▶ Resume' : '⏸ Pause'}</button>
              <button className="btn ghost sm" onClick={skip}>⏭ Skip</button>
            </div>
          </div>
        </div>
      </div>
      {s?.phase === 'countdown' && <div className="countdown" style={{ flexDirection: 'column', gap: 14 }} aria-live="assertive"><div className="row" style={{ gap: 12 }} aria-label={`${s.lights} of 5 start lights`}>{[1, 2, 3, 4, 5].map(i => <span key={i} style={{ width: 38, height: 38, borderRadius: '50%', background: i <= s.lights ? '#ff2b2b' : '#2a2d3a', boxShadow: i <= s.lights ? '0 0 22px #ff2b2b' : 'none', border: '2px solid #555' }} />)}</div><div style={{ fontSize: 22, letterSpacing: 2 }}>GRID P{s.startPos} of {s.field}</div></div>}
      {s?.phase === 'racing' && s.time < 1.2 && <div className="countdown" style={{ fontSize: 80 }}>GO!</div>}
      {s?.phase === 'racing' && s.sigOpen && <button className="btn primary" style={{ position: 'absolute', left: '50%', top: '38%', transform: 'translate(-50%,-50%)', fontSize: 28, padding: '22px 34px', zIndex: 5 }} onClick={() => act({ k: 'react' })} aria-label="Signal! Tap now">⚡ TAP NOW ({s.sigLeft.toFixed(1)}s)</button>}
      {s?.phase === 'racing' && s.sigTier && s.time - (race.lastSignal[pid] ? 0 : 0) >= 0 && !s.sigOpen && s.sigTier !== '' && <div className="sub" style={{ position: 'absolute', left: 10, top: 130 }}>Signal: {s.sigTier}</div>}
      {done !== null && <div className="countdown" style={{ flexDirection: 'column', background: 'rgba(5,6,16,.45)' }}><div style={{ fontSize: 54 }}>🏁 FINISH</div><div style={{ fontSize: 40, color: 'var(--yellow)' }}>P{done}</div></div>}
      {paused && <div className="countdown" style={{ fontSize: 40, background: 'rgba(5,6,16,.5)' }}>Paused</div>}
      <button className="btn ghost sm" style={{ position: 'absolute', top: 'calc(8px + var(--safe-t))', left: '50%', transform: 'translateX(-50%)', opacity: 0 }} onClick={() => go('home')} aria-label="hidden" tabIndex={-1} />
      <div style={{ display: 'none' }}>{me?.name}{getState().credits}</div>
    </div>
  )
}
