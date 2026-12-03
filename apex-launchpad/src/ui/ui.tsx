import { type ReactNode } from 'react'
import { STAT_KEYS, STAT_LABEL, type Stats } from '../data/cars'
import { CURRENCY } from '../data/economy'

export const fmt = (n: number) => n.toLocaleString('en-US')
/** Amount with the (configurable) currency icon, e.g. "🪙 1,500". */
export const money = (n: number) => `${CURRENCY.icon} ${fmt(n)}`
export const fmtLap = (t: number) => (t > 0 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}` : '-')
export function Modal({ children, onClose, center }: { children: ReactNode; onClose: () => void; center?: boolean }) {
  return <div className="modal-bg" role="dialog" aria-modal="true" onClick={e => { if (e.target === e.currentTarget) onClose() }}><div className={'modal' + (center ? ' center' : '')}>{children}</div></div>
}
export function Empty({ icon, title, text, action }: { icon: string; title: string; text?: string; action?: ReactNode }) {
  return <div className="empty"><div className="em" aria-hidden>{icon}</div><h3 style={{ color: 'var(--text)', margin: '6px 0' }}>{title}</h3>{text && <div className="sub">{text}</div>}{action && <div style={{ marginTop: 12 }}>{action}</div>}</div>
}
export function Stat6({ stats, base, compact }: { stats: Stats; base?: Stats; compact?: boolean }) {
  const keys = compact ? (['topSpeed', 'accel', 'handling', 'grip'] as const) : STAT_KEYS
  return (
    <div className="bars">
      {keys.map(k => { const v = stats[k], b = base?.[k] ?? v; return (
        <div className="bar" key={k}><span>{STAT_LABEL[k]}</span><div className="t"><i style={{ width: `${Math.min(100, (Math.min(v, b) / 60) * 100)}%` }} />{v > b && <u style={{ left: `${(b / 60) * 100}%`, width: `${((v - b) / 60) * 100}%` }} />}</div><b>{v}{v > b ? <span style={{ color: 'var(--green)' }}> +{v - b}</span> : null}</b></div>
      ) })}
    </div>
  )
}
export const Back = ({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) => <button className="btn ghost sm" onClick={onClick} aria-label={label}>← {label}</button>
