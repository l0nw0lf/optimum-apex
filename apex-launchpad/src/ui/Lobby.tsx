import { useEffect, useRef, useState } from 'react'
import { activeCar, useGame, pushToast } from '../state/store'
import { TRACKS, trackById } from '../data/tracks'
import { carById } from '../data/cars'
import { addBots, closeRoom, leaveRoom, patchRoom, removeBot, setReady, startRoom, useRooms, TEAMS, bandOf, MAX_PLAYERS, humanFrom, joinRoom } from '../game/rooms'
import { carRating } from '../game/garage'
import { useNav } from './nav'
import { CarIcon } from './CarIcon'
import { Empty } from './ui'

export function Lobby() {
  const g = useGame(); const rooms = useRooms(); const { lobbyCode, go, setLobbyCode, startRace } = useNav(); const car = activeCar(g)
  const room = lobbyCode ? rooms[lobbyCode] : undefined; const pid = g.profile!.playerId
  const [err, setErr] = useState(''); const [count, setCount] = useState<number | null>(null); const started = useRef(false)
  const isHost = room?.hostId === pid; const me = room?.participants.find(p => p.id === pid)

  useEffect(() => { if (lobbyCode && !room) { pushToast('That event is no longer available'); setLobbyCode(null); go('events') } }, [room, lobbyCode, go, setLobbyCode])
  // non-hosts follow the host into the race (same device, other tab)
  useEffect(() => {
    if (room && room.status === 'racing' && !isHost && me && !started.current) {
      started.current = true
      startRace({ code: room.code, trackId: room.trackId, laps: room.laps, participants: room.participants, seed: room.seed, teamMode: room.teamMode, autoBalance: room.autoBalance, title: room.title, isHost: false })
    }
  }, [room, isHost, me, startRace])
  useEffect(() => { if (count === null) return; if (count === 0) { const r = room!; started.current = true; startRace({ code: r.code, trackId: r.trackId, laps: r.laps, participants: r.participants, seed: r.seed, teamMode: r.teamMode, autoBalance: r.autoBalance, title: r.title, isHost: true }); setCount(null); return } const t = setTimeout(() => setCount(c => (c === null ? null : c - 1)), 700); return () => clearTimeout(t) }, [count]) // eslint-disable-line react-hooks/exhaustive-deps
  // returning to a lobby that finished racing: reset the room so it can be reused
  useEffect(() => { if (room && room.status !== 'lobby' && isHost && !started.current) closeRoom(room.code); if (room?.status === 'lobby') started.current = false }, [room?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!room) return <Empty icon="🔌" title="Loading event…" />
  const track = trackById(room.trackId)
  const leave = () => { leaveRoom(room.code, pid); setLobbyCode(null); go('events') }
  const copy = async () => { try { await navigator.clipboard.writeText(room.code); pushToast('Code copied') } catch { pushToast(`Code: ${room.code}`) } }
  const share = async () => { const text = `Join my Optimum Racing race! Code: ${room.code}`; try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); pushToast('Invite copied') } } catch { /* dismissed */ } }
  const start = () => { setErr(''); const r = startRoom(room.code, pid); if (!r.ok) { setErr(r.error); return } setCount(3) }
  const outOfBand = (r: number) => !!room.band && bandOf(r) !== room.band
  const myRt = carRating(car)
  const imIn = !!me

  return (
    <div className="pad stack">
      <div className="row between"><button className="btn ghost sm" onClick={leave}>← Leave</button><span className="chip">{room.isPublic ? 'Public' : 'Private'}{room.teamMode ? ' · Teams' : ''}</span></div>
      <div className="panel" style={{ textAlign: 'center' }}>
        <div className="sub">{room.title}</div>
        <div aria-label={`Room code ${room.code.split('').join(' ')}`} style={{ fontSize: 44, letterSpacing: '.3em', color: 'var(--yellow)', margin: '4px 0 6px', paddingLeft: '.3em' }}>{room.code}</div>
        <div className="row" style={{ justifyContent: 'center' }}><button className="btn ghost sm" onClick={copy}>📋 Copy code</button><button className="btn ghost sm" onClick={share}>📤 Share</button></div>
      </div>
      <div className="panel"><div className="row between"><div><b>{track.name}</b><div className="sub">{room.laps} laps · {track.theme}{room.band ? ` · Rating ${room.band}` : ''}{room.autoBalance ? ' · Auto-balance' : ''}</div></div><span className="chip y">{room.participants.length}/{room.maxPlayers}</span></div>
        {isHost && <div className="row" style={{ marginTop: 10 }}>
          <select aria-label="Track" className="input" style={{ minHeight: 40 }} value={room.trackId} onChange={e => patchRoom(room.code, r => ({ ...r, trackId: e.target.value }))}>{TRACKS.filter(t => g.ownedTracks.includes(t.id)).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <select aria-label="Laps" className="input" style={{ minHeight: 40, width: 90 }} value={room.laps} onChange={e => patchRoom(room.code, r => ({ ...r, laps: +e.target.value }))}>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} laps</option>)}</select>
        </div>}
      </div>
      {!imIn && <div className="banner">You were removed from this event. <button className="btn ghost sm" onClick={() => { const j = joinRoom(room.code, humanFrom(pid, g.profile!.name, car)); if (!j.ok) setErr(j.error) }}>Rejoin</button></div>}
      <div className="list" aria-label="Racers">
        {room.participants.map(p => { const m = carById(p.modelId); const mine = p.id === pid; const t = p.team !== undefined ? TEAMS[p.team] : null; return (
          <div className={'li' + (mine ? ' me' : '')} key={p.id}>
            <CarIcon family={m.family} color={p.cos.paint} size={64} title={m.name} />
            <div className="grow"><div>{p.name} {p.id === room.hostId && <span className="chip y">Host</span>} {p.isBot && <span className="chip">Bot</span>}</div>
              <div className="sub">{m.name} · Rating {p.rating}{outOfBand(p.rating) ? ' ⚠ outside band' : ''}{t ? ` · ${t.name}` : ''}</div></div>
            {p.ready || p.isBot ? <span className="chip g">Ready</span> : <span className="chip">Waiting</span>}
            {isHost && p.isBot && <button className="btn ghost sm" aria-label={`Remove ${p.name}`} onClick={() => removeBot(room.code, p.id)}>✕</button>}
          </div>) })}
      </div>
      {room.participants.length < room.maxPlayers && isHost && (
        <div className="row"><button className="btn ghost grow" onClick={() => addBots(room.code, 1, myRt)}>+ Add bot</button>{room.maxPlayers > 12 && room.participants.length < 12 && <button className="btn ghost grow" onClick={() => addBots(room.code, 12 - room.participants.length, myRt)}>Fill to 12</button>}<button className="btn ghost grow" onClick={() => addBots(room.code, room.maxPlayers - room.participants.length, myRt)}>Fill to {room.maxPlayers}</button></div>
      )}
      <div className="err" role="alert">{err}</div>
      {isHost
        ? <button className="btn primary big block" onClick={start} disabled={count !== null}>{count !== null ? `Starting in ${count}…` : 'Start race'}</button>
        : <button className={'btn big block ' + (me?.ready ? 'ghost' : 'green')} onClick={() => setReady(room.code, pid, !me?.ready)} disabled={!imIn}>{me?.ready ? 'Not ready' : 'Ready!'}</button>}
      <div className="muted-note">Local demo lobby: the code is real and validated on this device, and every other racer is a bot. There is no online matchmaking in this build.</div>
      {count !== null && <div className="countdown" style={{ position: 'fixed', background: 'rgba(5,6,16,.6)', zIndex: 60 }}>{count || 'GO'}</div>}
    </div>
  )
}
