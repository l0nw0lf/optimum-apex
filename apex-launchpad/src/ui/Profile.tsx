import { useGame, activeCar } from '../state/store'
import { xpForLevel, ACHIEVEMENTS } from '../data/progress'
import { trackById, TRACKS } from '../data/tracks'
import { carById } from '../data/cars'
import { carRating } from '../game/garage'
import { CarStage } from '../three/CarStage'
import { useNav } from './nav'
import { Empty, money } from './ui'

export function Profile() {
  const g = useGame(); const { go } = useNav(); const car = activeCar(g); const m = carById(car.modelId)
  const fav = Object.entries(g.stats.byTrack).sort((a, b) => b[1] - a[1])[0]
  const best = g.history.length ? Math.min(...g.history.map(h => h.pos)) : null
  return (
    <div className="pad stack">
      <div className="panel row"><div className="avatar" style={{ width: 72, height: 72, fontSize: 40 }}>{g.profile!.avatar}</div><div className="grow"><h1>{g.profile!.name}</h1><div className="sub">Level {g.level} · {g.profile!.mode === 'guest' ? 'Guest' : 'Demo profile'}</div><div className="xp" style={{ height: 8 }}><i style={{ width: `${(g.xp / xpForLevel(g.level)) * 100}%` }} /></div><div className="sub">{g.xp} / {xpForLevel(g.level)} XP</div></div></div>
      <div className="grid2">
        <div className="panel"><div className="sub">Trophies</div><div style={{ fontSize: 28 }}>🏆 {g.trophies}</div></div>
        <div className="panel"><div className="sub">Races</div><div style={{ fontSize: 28 }}>{g.stats.races}</div></div>
        <div className="panel"><div className="sub">Wins</div><div style={{ fontSize: 28 }}>{g.stats.wins}</div></div>
        <div className="panel"><div className="sub">Podiums</div><div style={{ fontSize: 28 }}>{g.stats.podiums}</div></div>
      </div>
      <div className="panel"><div className="kv"><span>Favorite track</span><b>{fav ? trackById(fav[0]).name : '-'}</b></div><div className="kv"><span>Best finish</span><b>{best ? `P${best}` : '-'}</b></div><div className="kv"><span>Starter</span><b>{carById(g.profile!.starterCarId).name} ({g.profile!.starterMode === 'random' ? 'random draw' : 'chosen'})</b></div></div>
      <div className="panel" style={{ padding: 0, overflow: 'hidden' }}><div style={{ height: 170 }}><CarStage family={m.family} cos={car.cosmetics} scene="card" interactive={false} reduced={g.settings.reducedMotion} /></div><div className="row between" style={{ padding: 10 }}><div><b>{m.name}</b><div className="sub">Rating {carRating(car)}</div></div><button className="btn ghost sm" onClick={() => go('garage')}>Garage</button></div></div>
      <section><h2>Achievements ({Object.keys(g.achievements).length}/{ACHIEVEMENTS.length})</h2>
        <div className="grid2">{ACHIEVEMENTS.map(a => { const on = !!g.achievements[a.id]; return <div key={a.id} className="li" style={{ opacity: on ? 1 : .5 }}><span style={{ fontSize: 26, filter: on ? 'none' : 'grayscale(1)' }}>{a.icon}</span><div className="grow"><div style={{ fontSize: 14 }}>{a.name}</div><div className="sub" style={{ fontSize: 11 }}>{a.desc}</div></div></div> })}</div></section>
      <section><h2>Race history</h2>
        {g.history.length === 0 ? <Empty icon="🏁" title="No races yet" text="Finish a race to start your record." /> : <div className="list">{g.history.slice(0, 15).map(h => <div className="li" key={h.id}><div className="rank">P{h.pos}</div><div className="grow"><div>{TRACKS.find(t => t.id === h.trackId)?.name}</div><div className="sub">{h.mode} · {h.carName} · {new Date(h.t).toLocaleDateString()}</div></div><div>{money(h.credits)}</div></div>)}</div>}</section>
    </div>
  )
}
