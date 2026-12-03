import { useState } from 'react'
import { actions, useGame, type QuestState } from '../state/store'
import { ACHIEVEMENTS, QUESTS } from '../data/progress'
import { CURRENCY, ECON, BLOCK_MILESTONES } from '../data/economy'
import { fmt, money, Empty } from './ui'

export function Rewards() {
  const g = useGame(); const [tab, setTab] = useState<'quests' | 'frag' | 'ach' | 'ledger'>('quests'); const [err, setErr] = useState('')
  const F = ECON.fragments
  const quest = (c: QuestState) => { const d = QUESTS.find(x => x.id === c.id)!; const done = c.progress >= d.goal; return (
    <div className="panel" key={c.id}><div className="row between"><b>{d.text}</b><span className="chip y">{money(d.credits)}</span></div><div className="xp" style={{ height: 10, margin: '8px 0' }}><i style={{ width: `${Math.min(100, (c.progress / d.goal) * 100)}%`, background: 'var(--green)' }} /></div>
      <div className="row between"><span className="sub">{Math.min(c.progress, d.goal)} / {d.goal}</span>{c.claimed ? <span className="chip g">Claimed</span> : <button className="btn green sm" disabled={!done} onClick={() => { const r = actions.claimQuest(c.id); if (!r.ok) setErr(r.error) }}>Claim</button>}</div></div>) }
  return (
    <div className="pad stack">
      <h1>Rewards</h1>
      <div className="grid2"><div className="panel"><div className="sub">{CURRENCY.name}</div><div style={{ fontSize: 26 }}>{money(g.credits)}</div></div><div className="panel"><div className="sub">Fragments</div><div style={{ fontSize: 26 }}>🧩 {g.fragments}/{F.perBlock}</div></div></div>
      <div className="banner"><b>How to earn:</b> finish races (the podium pays {Object.values(ECON.podium).map(fmt).join(' / ')}), complete quests, collect fragments, unlock achievements and level up. {CURRENCY.name} are earned only. They can't be bought with real money, so nobody can pay to win.</div>
      <div className="seg" role="tablist"><button role="tab" aria-pressed={tab === 'quests'} onClick={() => setTab('quests')}>Quests</button><button role="tab" aria-pressed={tab === 'frag'} onClick={() => setTab('frag')}>Fragments</button><button role="tab" aria-pressed={tab === 'ach'} onClick={() => setTab('ach')}>Achievements</button><button role="tab" aria-pressed={tab === 'ledger'} onClick={() => setTab('ledger')}>History</button></div>
      {tab === 'quests' && <div className="stack"><h2>Daily</h2>{g.quests.daily.map(quest)}<h2>Weekly</h2>{g.quests.weekly.map(quest)}<div className="muted-note">Daily quests refresh every day and weekly quests every Monday (UTC). Later races in a day pay {Math.round(ECON.reducedPayMultiplier * 100)}% after {ECON.dailyFullPayRaces} races to keep farming pointless.</div><div className="err" role="alert">{err}</div></div>}
      {tab === 'frag' && <div className="stack">
        <div className="panel"><h2 style={{ marginTop: 0 }}>Coded fragments</h2><div className="sub">Inspired by network coding: small coded pieces that mean little alone, but combine into something bigger. Finish races, make podiums and hit perfect Signal reactions to collect fragments. Every {F.perBlock} fragments assemble into a coded block worth {money(F.blockReward)}.</div>
          <div className="xp" style={{ height: 12, margin: '10px 0' }}><i style={{ width: `${(g.fragments / F.perBlock) * 100}%`, background: 'var(--yellow)' }} /></div><div className="row between"><span className="sub">{g.fragments} / {F.perBlock} fragments</span><b>🧩 {g.blocks} blocks</b></div></div>
        <div className="list">{BLOCK_MILESTONES.map(m => <div className="li" key={m.item}><div className="grow"><div>{m.label}</div><div className="sub">Assemble {m.blocks} blocks</div></div><span className={'chip ' + (g.blocks >= m.blocks ? 'g' : '')}>{g.blocks >= m.blocks ? 'Unlocked' : `${g.blocks}/${m.blocks}`}</span></div>)}</div>
        <div className="muted-note">Team fragment challenges need the online server (teams are not available offline).</div></div>}
      {tab === 'ach' && <div className="list">{ACHIEVEMENTS.map(a => { const on = !!g.achievements[a.id]; return <div className="li" key={a.id} style={{ opacity: on ? 1 : .6 }}><span style={{ fontSize: 28 }}>{a.icon}</span><div className="grow"><div>{a.name}</div><div className="sub">{a.desc}</div></div><span className={'chip ' + (on ? 'g' : '')}>{on ? 'Done' : money(a.credits)}</span></div> })}</div>}
      {tab === 'ledger' && (g.ledger.length === 0 ? <Empty icon="🧾" title="Nothing yet" text={`Every ${CURRENCY.name} you earn or spend shows up here.`} /> : <div className="list">{g.ledger.map(t => <div className="li" key={t.id}><div className="grow"><div>{t.label}</div><div className="sub">{new Date(t.t).toLocaleString()}</div></div><div style={{ textAlign: 'right' }}>{t.credits !== 0 && <div className={t.credits > 0 ? 'ledger-pos' : 'ledger-neg'}>{t.credits > 0 ? '+' : ''}{fmt(t.credits)} {CURRENCY.icon}</div>}</div></div>)}</div>)}
    </div>
  )
}
