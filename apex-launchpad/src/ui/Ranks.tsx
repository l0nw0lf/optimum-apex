import { useState } from 'react'
import { activeCar, useGame } from '../state/store'
import { TRACKS } from '../data/tracks'
import { carById } from '../data/cars'
import { SEASON_MILESTONES, seasonName } from '../data/economy'
import { CarIcon } from './CarIcon'
import { Empty, fmtLap } from './ui'

/** Honest rankings: everything on the Personal tabs is real data from this device. Community rankings need the server. */
export function Ranks() {
  const g = useGame(); const [tab, setTab] = useState<'season' | 'personal' | 'community'>('season'); const car = activeCar(g)
  const s = g.season
  return (
    <div className="pad stack">
      <h1>Championship</h1>
      <div className="seg" role="tablist"><button role="tab" aria-pressed={tab === 'season'} onClick={() => setTab('season')}>Season</button><button role="tab" aria-pressed={tab === 'personal'} onClick={() => setTab('personal')}>Personal bests</button><button role="tab" aria-pressed={tab === 'community'} onClick={() => setTab('community')}>Community</button></div>
      {tab === 'season' && <>
        <div className="panel row between"><div><div className="sub">{seasonName(s.id)}</div><div style={{ fontSize: 30, color: 'var(--yellow)' }}>{s.points} pts</div></div><CarIcon family={carById(car.modelId).family} color={car.cosmetics.paint} size={64} /></div>
        <div className="grid2"><div className="panel"><div className="sub">Races</div><b>{s.races}</b></div><div className="panel"><div className="sub">Wins / podiums</div><b>{s.wins} / {s.podiums}</b></div></div>
        <h2>Season milestones</h2>
        <div className="list">{SEASON_MILESTONES.map(m => <div className="li" key={m.item}><div className="grow"><div>{m.label}</div><div className="sub">{m.points} points</div></div><span className={'chip ' + (s.points >= m.points ? 'g' : '')}>{s.points >= m.points ? 'Unlocked' : `${s.points}/${m.points}`}</span></div>)}</div>
        <div className="muted-note">Points: 25 / 18 / 15 / 12 / 10 / 8 / 6 / 4 / 2 / 1 for the top ten in races with at least 4 racers. These are your personal season points. Seasons run per quarter.</div>
        {g.seasonHistory.length > 0 && <><h2>Past seasons</h2><div className="list">{g.seasonHistory.map(h => <div className="li" key={h.id}><div className="grow">{seasonName(h.id)}</div><b>{h.points} pts</b></div>)}</div></>}
      </>}
      {tab === 'personal' && (Object.keys(g.records).length === 0 ? <Empty icon="⏱️" title="No records yet" text="Finish a race and your best laps and speeds appear here." /> :
        <div className="list">{TRACKS.filter(t => g.records[t.id]).map(t => { const r = g.records[t.id]; return <div className="panel" key={t.id}><div className="row between"><b>{t.name}</b><span className="chip">Best P{r.bestFinish}</span></div>
          <div className="kv"><span>Best lap</span><b>{fmtLap(r.bestLap)}</b></div><div className="kv"><span>Top speed</span><b>{Math.round(r.topSpeed * 3.6)} km/h</b></div><div className="kv"><span>Races</span><b>{r.races}</b></div></div> })}</div>)}
      {tab === 'community' && <Empty icon="🌐" title="Community rankings need the server" text="Global and team leaderboards are only real when you're connected to the Optimum racing server, where results are verified. Nothing here is simulated. Connect to a server in Settings to see them." />}
    </div>
  )
}
