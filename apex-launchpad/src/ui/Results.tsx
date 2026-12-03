import { useGame } from '../state/store'
import { useNav } from './nav'
import { CarIcon } from './CarIcon'
import { trackById } from '../data/tracks'
import { TEAMS } from '../game/rooms'
import { fmt } from './ui'
import { CURRENCY } from '../data/economy'
const fmtT = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`

export function Results() {
  const { result, go, startRace, quickRace, setLobbyCode } = useNav(); const g = useGame()
  if (!result) return null
  const { rows, rec, fastest, teamScores, setup } = result; const track = trackById(setup.trackId)
  const top = rows.slice(0, 3); const me = rows.find(r => r.isPlayer)!
  const again = () => { if (setup.code) { setLobbyCode(setup.code); go('lobby') } else startRace({ ...setup, seed: (Math.random() * 2 ** 31) >>> 0 }) }
  const order = [top[1], top[0], top[2]].filter(Boolean)
  return (
    <div className="pad stack">
      <div style={{ textAlign: 'center' }}><div className="sub">{track.name} · {setup.title}</div><h1>{me.pos === 1 ? '🏆 Victory!' : me.pos <= 3 ? '🎉 Podium finish' : `You finished P${me.pos}`}</h1></div>
      <div className="podium" aria-label="Podium">
        {order.map(r => <div key={r.id} className={`step s${r.pos}`}><CarIcon family={r.family as 'coupe'} color={r.paint} size={72} /><div style={{ fontSize: 22 }}>{r.pos}</div><div style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</div></div>)}
      </div>
      {teamScores && (
        <div className="panel"><h2>Team result</h2><div className="row">{TEAMS.map((t, i) => <div key={t.name} className="li grow" style={{ borderColor: t.color, flexDirection: 'column', alignItems: 'center' }}><b style={{ color: t.color }}>{t.name}</b><div style={{ fontSize: 28 }}>{teamScores[i]}</div>{teamScores[i] > teamScores[1 - i] && <span className="chip y">Winner</span>}</div>)}</div></div>
      )}
      <div className="panel"><h2>Rewards</h2>
        <div className="kv"><span>{CURRENCY.icon} {CURRENCY.name}</span><b className="ledger-pos">+{fmt(rec.credits)}</b></div>
        <div className="kv"><span>⭐ XP</span><b>+{rec.xp}</b></div>
        <div className="kv"><span>🏆 Level</span><b>{g.level}</b></div>
        <div className="kv"><span>Fastest lap</span><b>{fastest.name ? `${fastest.name} ${fmtT(fastest.t)}` : '-'}</b></div>
        <div className="muted-note" style={{ marginTop: 6 }}>Rewards cover finishing, not just winning. Later races in a day pay less to keep grinding fair.</div>
      </div>
      <div><h2>Standings</h2>
        <div className="list">{rows.map(r => (
          <div className={'li' + (r.isPlayer ? ' me' : '')} key={r.id}><div className="rank">{r.pos}</div><CarIcon family={r.family as 'coupe'} color={r.paint} size={54} /><div className="grow"><div style={{ color: r.team !== undefined ? TEAMS[r.team].color : undefined }}>{r.name}</div><div className="sub">{r.carName} · Rating {r.rating}</div></div><div className="sub" style={{ textAlign: 'right' }}>{r.pos === 1 ? fmtT(r.finishT) : `+${(r.finishT - rows[0].finishT).toFixed(2)}s`}</div></div>))}</div>
      </div>
      <div className="stack">
        <button className="btn primary big block" onClick={again}>{setup.code ? 'Back to lobby' : 'Race again'}</button>
        <div className="row"><button className="btn blue grow" onClick={() => go('garage')}>Upgrade</button><button className="btn ghost grow" onClick={() => go('home')}>Home</button></div>
        {!setup.code && <button className="btn ghost block sm" onClick={quickRace}>New quick race on {track.name}</button>}
      </div>
    </div>
  )
}
