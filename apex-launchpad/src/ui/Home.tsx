import { useState } from 'react'
import { actions, activeCar, useGame } from '../state/store'
import { carById } from '../data/cars'
import { carRating } from '../game/garage'
import { CarStage } from '../three/CarStage'
import { QUESTS } from '../data/progress'
import { trackById } from '../data/tracks'
import { DEMO_EVENTS, joinDemo, humanFrom, useRooms } from '../game/rooms'
import { useNav } from './nav'
import { Modal, money, Empty } from './ui'
import { CURRENCY } from '../data/economy'
import { CarIcon } from './CarIcon'

export function Home() {
  const g = useGame(); const { go, quickRace, setLobbyCode, trackId } = useNav(); const rooms = useRooms()
  const car = activeCar(g); const m = carById(car.modelId)
  const [tut, setTut] = useState(!g.tutorialDone)
  const [err, setErr] = useState('')
  const open = Object.values(rooms).filter(r => r.isPublic && r.status === 'lobby' && !r.demo)
  const join = (id: string) => {
    const d = DEMO_EVENTS.find(x => x.id === id)!
    const me = humanFrom(g.profile!.playerId, g.profile!.name, car)
    if (d.band && carRating(car) < 270) { setErr('Your car is outside that event\'s rating band'); return }
    const room = joinDemo(d, me); setLobbyCode(room.code); go('lobby')
  }
  return (
    <div className="pad stack">
      <section className="panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ height: 210, background: 'radial-gradient(circle at 50% 85%,#3f4590,#1b1e3a)' }}><CarStage family={m.family} cos={car.cosmetics} scene="card" interactive={false} reduced={g.settings.reducedMotion} /></div>
        <div className="row between" style={{ padding: 12 }}>
          <div><h2 style={{ margin: 0 }}>{m.name}</h2><div className="sub">{m.blurb} · Car Rating {carRating(car)}</div></div>
          <button className="btn ghost sm" onClick={() => go('garage')}>Garage</button>
        </div>
        <div className="row" style={{ padding: '0 12px 12px' }}>
          <button className="btn primary big grow" onClick={quickRace}>🏁 Race Now</button>
        </div>
        <div className="muted-note" style={{ padding: '0 12px 12px' }}>Quick race on <b>{trackById(trackId).name}</b> with 9 bot racers. Change track in Races.</div>
      </section>

      <section>
        <div className="row between"><h2>Daily quests</h2><button className="btn ghost sm" onClick={() => go('rewards')}>All rewards</button></div>
        <div className="list">
          {g.quests.daily.map(c => { const d = QUESTS.find(x => x.id === c.id)!; const done = c.progress >= d.goal; return (
            <div className="li" key={c.id}>
              <div className="grow"><div>{d.text}</div><div className="sub">{Math.min(c.progress, d.goal)} / {d.goal} · {money(d.credits)}</div></div>
              {c.claimed ? <span className="chip g">Claimed</span> : <button className="btn green sm" disabled={!done} onClick={() => actions.claimQuest(c.id)}>Claim</button>}
            </div>) })}
        </div>
      </section>

      <section>
        <h2>Community events</h2>
        <div className="muted-note" style={{ marginBottom: 8 }}>Demo events: joining starts a local lobby filled with bot racers.</div>
        <div className="list">
          {DEMO_EVENTS.map(d => (
            <div className="li" key={d.id}><div className="grow"><div>{d.title}</div><div className="sub">{trackById(d.trackId).name} · {d.laps} laps · {d.players}/{d.max} racers{d.teamMode ? ' · Teams' : ''}</div></div><button className="btn blue sm" onClick={() => join(d.id)}>Join</button></div>
          ))}
          {open.map(r => (<div className="li" key={r.code}><div className="grow"><div>{r.title}</div><div className="sub">Code {r.code} · {r.participants.length}/{r.maxPlayers}</div></div><button className="btn ghost sm" onClick={() => { setLobbyCode(r.code); go('lobby') }}>Open</button></div>))}
        </div>
        <div className="err" role="alert">{err}</div>
      </section>

      <section>
        <button className="btn ghost block" onClick={() => go("hub")}>About Optimum Racing: Signal · Accelerate · RLNC · Flexnodes</button>
        <h2>Recent results</h2>
        {g.history.length === 0 ? <Empty icon="🏁" title="No races yet" text="Your finishes will show up here." action={<button className="btn primary" onClick={quickRace}>Start your first race</button>} /> : (
          <div className="list">{g.history.slice(0, 4).map(h => { const mm = [...Array(1)].map(() => h)[0]; return (
            <div className="li" key={h.id}><div className="rank">P{mm.pos}</div><div className="grow"><div>{trackById(h.trackId).name}</div><div className="sub">{h.carName} · {h.field} racers</div></div><div style={{ textAlign: 'right' }}><div>{money(h.credits)}</div><div className="sub">+{h.xp} XP</div></div></div>) })}</div>
        )}
      </section>

      {tut && (
        <Modal onClose={() => { actions.finishTutorial(); setTut(false) }} center>
          <h2>Welcome to Optimum Racing</h2>
          <div className="stack" style={{ margin: '8px 0 14px' }}>
            <div className="row"><span style={{ fontSize: 28 }}>🚗</span><div><b>Make it yours.</b><div className="sub">Paint, wheels, spoilers, decals and upgrades in the Garage.</div></div></div>
            <div className="row"><span style={{ fontSize: 28 }}>👀</span><div><b>Cars drive themselves.</b><div className="sub">Watch the race and make a few smart calls when prompted. No steering needed.</div></div></div>
            <div className="row"><span style={{ fontSize: 28 }}>{CURRENCY.icon}</span><div><b>Earn and unlock.</b><div className="sub">Win {CURRENCY.name} and XP, buy upgrades and new tracks, join events with a code.</div></div></div>
          </div>
          <button className="btn primary block" onClick={() => { actions.finishTutorial(); setTut(false) }}>Let's go</button>
        </Modal>
      )}
      <div style={{ display: 'none' }}><CarIcon family="coupe" /></div>
    </div>
  )
}
