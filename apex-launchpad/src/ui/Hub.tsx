import { useGame } from '../state/store'
import { ECON } from '../data/economy'
const FRAGMENTS_PER_BLOCK = ECON.fragments.perBlock
import { OptimumLogo } from './Logo'
import { useNav } from './nav'

const cards = [
  { t: 'Signal', ic: '📡', d: 'Every ~30 s a Signal window opens in a race. Tap it fast: under 0.45 s is a Perfect (+3.5% speed for 4 s), under 0.85 s a Good one. Miss it and the car reacts for you, slower.' },
  { t: 'Accelerate', ic: '⚡', d: 'Boost costs energy and has a cooldown, so you cannot hold it down. It is worth most on straights and fast sections and almost nothing in slow corners. Knowing WHEN to boost is the skill.' },
  { t: 'RLNC', ic: '🧩', d: 'Races drop fragments of a shared block. Collect enough fragments to complete a block and earn a bonus. Team events reward fragments for the whole team.' },
  { t: 'Flexnodes', ic: '🌐', d: 'Community events and team competitions: races with room codes, team scoring and season milestones. Live community competitions need the server (not included in this build).' },
  { t: 'Console', ic: '📟', d: 'Your performance dashboard: lap times, speeds, sectors, acceleration and history.' },
]
export function Hub() {
  const g = useGame(); const { go } = useNav()
  return (
    <div className="pad stack">
      <div style={{ textAlign: 'center' }}><OptimumLogo size={110} glow /><h1 style={{ marginTop: 4 }}>OPTIMUM RACING</h1><div className="sub" style={{ letterSpacing: '.25em' }}>SPEED IS MONEY</div></div>
      <div className="panel"><div className="row between"><b>RLNC fragments</b><span className="chip">{g.fragments % FRAGMENTS_PER_BLOCK}/{FRAGMENTS_PER_BLOCK}</span></div><div className="sub">{g.blocks} block{g.blocks === 1 ? '' : 's'} completed</div></div>
      {cards.map(c => <div className="panel" key={c.t}><div className="row"><span style={{ fontSize: 26 }} aria-hidden>{c.ic}</span><div><b>{c.t}</b><div className="sub">{c.d}</div></div></div>{c.t === 'Console' && <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => go('console')}>Open Console</button>}</div>)}
      <div className="panel"><div className="row between"><b>🔮 Predictions</b><span className="chip">Coming soon</span></div><div className="sub">Not part of this build. No money, no staking, nothing to play yet.</div></div>
      <div className="panel"><b>deRAM</b><div className="sub">A future inspiration for the game's identity only. Nothing here is connected to deRAM or to any blockchain, and no real value moves through this game.</div></div>
      <div className="muted-note">All Optimum themes in this game are creative interpretations. Credits are in-game only.</div>
    </div>
  )
}
