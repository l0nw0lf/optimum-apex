import { useState } from 'react'
import { activeCar, useGame } from '../state/store'
import { TRACKS, trackById } from '../data/tracks'
import { carRating } from '../game/garage'
import { MAX_PLAYERS, TEAMS, createRoom, humanFrom, joinRoom, DEMO_EVENTS, joinDemo, useRooms, bandOf, norm } from '../game/rooms'
import { useNav } from './nav'
import { Empty } from './ui'

type Tab = 'create' | 'join' | 'public' | 'teams'
export function Events() {
  const g = useGame(); const { go, setLobbyCode } = useNav(); const rooms = useRooms(); const car = activeCar(g); const rt = carRating(car)
  const [tab, setTab] = useState<Tab>('create')
  const [trackId, setTrackId] = useState(g.ownedTracks[0]); const [laps, setLaps] = useState(3); const [max, setMax] = useState(12)
  const [pub, setPub] = useState(true); const [teams, setTeams] = useState(false); const [bandOn, setBandOn] = useState(false); const [bal, setBal] = useState(true)
  const [code, setCode] = useState(''); const [err, setErr] = useState('')
  const me = () => humanFrom(g.profile!.playerId, g.profile!.name, car)

  const create = (forceTeams?: boolean) => {
    const r = createRoom({ host: me(), trackId, laps, maxPlayers: max, isPublic: pub, teamMode: forceTeams ?? teams, band: bandOn ? bandOf(rt) : null, autoBalance: bal })
    setLobbyCode(r.code); go('lobby')
  }
  const join = () => {
    setErr(''); const r = joinRoom(code, me()); if (!r.ok) { setErr(r.error); return }
    setLobbyCode(r.value.code); go('lobby')
  }
  const open = Object.values(rooms).filter(r => r.isPublic && r.status === 'lobby' && !r.demo)
  const Toggle = ({ v, set, label, hint }: { v: boolean; set: (b: boolean) => void; label: string; hint?: string }) => (
    <div className="row between"><div><div>{label}</div>{hint && <div className="sub">{hint}</div>}</div><button className="seg" style={{ width: 96 }} role="switch" aria-checked={v} aria-label={label} onClick={() => set(!v)}><span style={{ flex: 1, minHeight: 34, borderRadius: 8, background: !v ? 'var(--blue)' : 'transparent', display: 'grid', placeItems: 'center', fontSize: 13 }}>Off</span><span style={{ flex: 1, minHeight: 34, borderRadius: 8, background: v ? 'var(--blue)' : 'transparent', display: 'grid', placeItems: 'center', fontSize: 13 }}>On</span></button></div>
  )
  const TABS: [Tab, string][] = [['create', 'Create'], ['join', 'Join'], ['public', 'Public'], ['teams', 'Teams']]
  return (
    <div className="pad stack">
      <h1>Events</h1>
      <div className="seg" role="tablist">{TABS.map(([id, l]) => <button key={id} role="tab" aria-pressed={tab === id} onClick={() => { setTab(id); setErr('') }}>{l}</button>)}</div>
      <div className="banner">Local demo lobbies: codes are created and validated on this device, and other racers are bots. Lobbies hold up to {MAX_PLAYERS} racers.</div>

      {tab === 'create' && (
        <div className="stack">
          <div className="field"><label htmlFor="trk">Track</label><select id="trk" className="input" value={trackId} onChange={e => setTrackId(e.target.value)}>{TRACKS.filter(t => g.ownedTracks.includes(t.id)).map(t => <option key={t.id} value={t.id}>{t.name} ({t.theme})</option>)}</select><div className="sub">Want more? Unlock tracks in the Races tab.</div></div>
          <div className="field"><label htmlFor="laps">Laps: {laps}</label><input id="laps" type="range" min={1} max={5} value={laps} onChange={e => setLaps(+e.target.value)} /></div>
          <div className="field"><label htmlFor="max">Max racers: {max}</label><input id="max" type="range" min={2} max={MAX_PLAYERS} value={max} onChange={e => setMax(+e.target.value)} /></div>
          <Toggle v={pub} set={setPub} label="Public event" hint="Public events appear in the Public list" />
          <Toggle v={teams} set={setTeams} label="Team format" hint="Two balanced teams, Blaze vs Frost" />
          <Toggle v={bandOn} set={setBandOn} label={`Rating band ${bandOf(rt)}`} hint="Only cars in your rating band can join" />
          <Toggle v={bal} set={setBal} label="Auto-balance" hint="Catch-up modifier narrows pace gaps" />
          <button className="btn primary big block" onClick={() => create()}>Create event</button>
        </div>
      )}
      {tab === 'join' && (
        <div className="stack">
          <div className="field"><label htmlFor="code">Room code</label><input id="code" className="input code" inputMode="text" autoCapitalize="characters" autoComplete="off" maxLength={8} placeholder="ABCDE" value={code} onChange={e => { setCode(norm(e.target.value)); setErr('') }} onKeyDown={e => { if (e.key === 'Enter') join() }} /></div>
          <div className="err" role="alert">{err}</div>
          <button className="btn primary big block" disabled={code.length < 4} onClick={join}>Join event</button>
          <div className="muted-note">Codes are five letters or digits. Ask the host to share theirs from the lobby.</div>
        </div>
      )}
      {tab === 'public' && (
        <div className="stack">
          <h2>Open events</h2>
          {open.length === 0 && <Empty icon="📭" title="No open events on this device" text="Create one, or try the demo events below." />}
          <div className="list">{open.map(r => (
            <div className="li" key={r.code}><div className="grow"><div>{r.title}</div><div className="sub">{trackById(r.trackId).name} · {r.participants.length}/{r.maxPlayers} · Code {r.code}</div></div><button className="btn blue sm" onClick={() => { const j = joinRoom(r.code, me()); if (j.ok || (!j.ok && j.error.includes('already'))) { setLobbyCode(r.code); go('lobby') } else setErr(j.error) }}>Join</button></div>))}</div>
          <h2>Demo community events</h2>
          <div className="list">{DEMO_EVENTS.map(d => (
            <div className="li" key={d.id}><div className="grow"><div>{d.title}</div><div className="sub">{trackById(d.trackId).name} · {d.laps} laps · {d.players}/{d.max}{d.teamMode ? ' · Teams' : ''}</div></div><button className="btn blue sm" onClick={() => { const room = joinDemo(d, me()); setLobbyCode(room.code); go('lobby') }}>Join</button></div>))}</div>
          <div className="err" role="alert">{err}</div>
        </div>
      )}
      {tab === 'teams' && (
        <div className="stack">
          <div className="panel"><h2>Team events</h2><div className="sub">Racers are split into two balanced teams by Car Rating, with a spread of body shapes on each side. Everyone's finishing position scores points for their team.</div>
            <div className="row" style={{ margin: '10px 0' }}>{TEAMS.map((t, i) => <div key={t.name} className="li grow" style={{ borderColor: t.color }}><div style={{ width: 14, height: 14, borderRadius: 4, background: t.color }} /><b>{t.name}</b>{i === 0 ? <span className="sub">orange</span> : <span className="sub">blue</span>}</div>)}</div>
            <div className="muted-note">Scoring: 1st 25 · 2nd 18 · 3rd 15 · 4th 12 · 5th 10 · 6th 8 · 7th 6 · 8th 4 · 9th 2 · 10th 1.</div>
            <button className="btn primary block" style={{ marginTop: 10 }} onClick={() => { setTeams(true); create(true) }}>Create a team event</button></div>
          <div className="panel"><h3>Your team record</h3><div className="kv"><span>Team events raced</span><b>{g.history.filter(h => h.team).length}</b></div><div className="kv"><span>Team wins</span><b>{g.history.filter(h => h.teamWon).length}</b></div></div>
        </div>
      )}
    </div>
  )
}
