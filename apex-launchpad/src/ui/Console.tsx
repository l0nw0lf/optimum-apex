import { TRACKS, trackById } from '../data/tracks'
import { useGame } from '../state/store'
import { Empty, fmtLap } from './ui'

/** Optimum Console: your performance dashboard. Every number comes from races you ran on this device. */
export function Console() {
  const g = useGame(); const T = g.telemetry
  if (!T.length) return <div className="pad stack"><h1>Console</h1><Empty icon="📟" title="No telemetry yet" text="Finish a race and your lap times, speeds, sectors and acceleration show up here." /></div>
  const avg = (f: (t: typeof T[number]) => number) => T.reduce((a, t) => a + f(t), 0) / T.length
  const last = T[0]
  const spark = (vals: number[], w = 260, h = 46, invert = false) => { const mn = Math.min(...vals), mx = Math.max(...vals), r = mx - mn || 1
    return <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label="trend"><polyline fill="none" stroke="var(--blue,#5aa9ff)" strokeWidth="2" points={vals.map((v, i) => `${(i / Math.max(1, vals.length - 1)) * w},${h - 4 - ((invert ? mx - v : v - mn) / r) * (h - 8)}`).join(' ')} /></svg> }
  const laps = last.laps
  return (
    <div className="pad stack">
      <h1>Console</h1>
      <div className="grid2">
        <div className="panel"><div className="sub">Avg speed</div><b>{Math.round(avg(t => t.avgSpeed) * 3.6)} km/h</b></div>
        <div className="panel"><div className="sub">Top speed</div><b>{Math.round(Math.max(...T.map(t => t.topSpeed)) * 3.6)} km/h</b></div>
        <div className="panel"><div className="sub">Acceleration, 162→198 km/h</div><b>{avg(t => t.accelTime).toFixed(1)} s</b></div>
        <div className="panel"><div className="sub">Best signal reaction</div><b>{(() => { const v = T.map(t => t.signalBest).filter(x => x > 0 && x < 9); return v.length ? `${Math.round(Math.min(...v) * 1000)} ms` : '-' })()}</b></div>
        <div className="panel"><div className="sub">Passes / encounters won</div><b>{T.reduce((a, t) => a + t.passes, 0)} / {T.reduce((a, t) => a + t.encWon, 0)}</b></div>
        <div className="panel"><div className="sub">Boosts used</div><b>{T.reduce((a, t) => a + t.boosts, 0)}</b></div>
      </div>
      <h2>Last race · {trackById(last.trackId).name}</h2>
      <div className="panel stack"><div className="kv"><span>Grid → finish</span><b>P{last.grid + 1} → P{last.pos}</b></div><div className="kv"><span>Best lap</span><b>{fmtLap(last.bestLap)}</b></div>
        <div className="sub">Lap times</div>{laps.length > 1 ? spark(laps, 260, 46, true) : <div className="sub">{laps.map(fmtLap).join(' · ')}</div>}
        <div className="sub">Best sectors</div><div className="row" style={{ gap: 8 }}>{last.sectorBest.map((s, i) => <span className="chip" key={i}>S{i + 1} {s.toFixed(1)}s</span>)}</div></div>
      <h2>Personal records</h2>
      <div className="list">{TRACKS.filter(t => g.records[t.id]).map(t => { const r = g.records[t.id]; return <div className="li" key={t.id}><div className="grow"><div>{t.name}</div><div className="sub">{r.races} races · top {Math.round(r.topSpeed * 3.6)} km/h</div></div><b>{fmtLap(r.bestLap)}</b></div> })}</div>
      <h2>Race history</h2>
      <div className="list">{T.slice(0, 12).map(t => <div className="li" key={t.id}><div className="rank">P{t.pos}</div><div className="grow"><div>{trackById(t.trackId).name}</div><div className="sub">best {fmtLap(t.bestLap)} · avg {Math.round(t.avgSpeed * 3.6)} km/h · {t.field} racers</div></div></div>)}</div>
      <div className="muted-note">Local data from this device. Rankings against other players need the server.</div>
    </div>
  )
}
