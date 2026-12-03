import { useMemo, useState } from 'react'
import { actions, activeCar, getState, itemLockReason, itemOwned, useGame, findItem, type State } from '../state/store'
import { CARS, STAT_KEYS, carById, rating } from '../data/cars'
import { CATALOG, ACCENT_CATALOG, type CosCat, type Item } from '../data/cosmetics'
import { UPGRADES } from '../data/upgrades'
import { derivedStats, carRating, type Cosmetics } from '../game/garage'
import { CarStage } from '../three/CarStage'
import { CarIcon } from './CarIcon'
import { Modal, Stat6, fmt, money } from './ui'
import { CURRENCY, ECON } from '../data/economy'
import { useNav } from './nav'
import { pushToast } from '../state/store'

type Tab = 'cars' | 'paint' | 'decals' | 'wheels' | 'spoiler' | 'kit' | 'parts'
const TABS: { id: Tab; ic: string; label: string }[] = [
  { id: 'cars', ic: '🚗', label: 'Cars' }, { id: 'paint', ic: '🎨', label: 'Paint' }, { id: 'decals', ic: '🏷️', label: 'Decals' },
  { id: 'wheels', ic: '🛞', label: 'Wheels' }, { id: 'spoiler', ic: '🪽', label: 'Spoiler' }, { id: 'kit', ic: '🧰', label: 'Body Kit' }, { id: 'parts', ic: '⚙️', label: 'Parts' },
]
type Pv = Partial<Record<CosCat | 'accent', string>>
const KEYMAP: Record<CosCat, keyof Cosmetics> = { paint: 'paint', finish: 'finish', wheel: 'wheel', rim: 'rim', spoiler: 'spoiler', decal: 'decal', livery: 'livery', kit: 'kit', conversion: 'conversion' }

export function Garage() {
  const g = useGame(); const { go, quickRace } = useNav()
  const car = activeCar(g); const model = carById(car.modelId)
  const [tab, setTab] = useState<Tab>('cars'); const [pv, setPv] = useState<Pv>({}); const [expand, setExpand] = useState(false)
  const [upg, setUpg] = useState(false); const [buyCar, setBuyCar] = useState<string | null>(null); const [conv, setConv] = useState<string | null>(null)
  const [err, setErr] = useState(''); const [sub, setSub] = useState<Record<string, string>>({})

  const shown: Cosmetics = useMemo(() => {
    const c = { ...car.cosmetics }
    for (const [k, v] of Object.entries(pv)) { if (k === 'accent') c.accent = v!; else (c as unknown as Record<string, string>)[KEYMAP[k as CosCat]] = v! }
    return c
  }, [car.cosmetics, pv])

  const stats = derivedStats(car); const base = model.base; const rt = carRating(car)
  const changes = (Object.entries(pv) as [CosCat | 'accent', string][]).filter(([k, v]) => (k === 'accent' ? car.cosmetics.accent !== v : car.cosmetics[KEYMAP[k as CosCat]] !== v))
  const needBuy = changes.filter(([k, v]) => k !== 'accent' && !itemOwned(g, k as CosCat, v))
  const cost = needBuy.reduce((a, [k, v]) => a + (findItem(k as CosCat, v)?.price ?? 0), 0)

  const preview = (cat: CosCat | 'accent', id: string) => {
    setErr('')
    if (cat === 'conversion' && id !== 'none' && car.cosmetics.conversion !== id) { setConv(id); return }
    setPv(p => ({ ...p, [cat]: id }))
  }
  const apply = () => {
    setErr('')
    if (cost > g.credits) { setErr(`Not enough ${CURRENCY.name} (need ${fmt(cost - g.credits)} more)`); return }
    for (const [k, v] of changes) {
      if (k === 'accent') { actions.setAccent(car.id, v); continue }
      const cat = k as CosCat
      const lock = itemLockReason(getState(), cat, v, model.family); if (lock) { setErr(lock); return }
      if (!itemOwned(getState(), cat, v)) { const r = actions.buyItem(cat, v, model.family); if (!r.ok) { setErr(r.error); return } }
      const r2 = actions.equip(car.id, cat, v); if (!r2.ok) { setErr(r2.error); return }
    }
    setPv({}); pushToast('Looks updated')
  }

  const ItemRow = ({ cat, items, current, accent }: { cat: CosCat; items: Item[]; current: string; accent?: boolean }) => (
    <div className="items" role="listbox" aria-label={cat}>
      {items.map(it => {
        const key = accent ? 'accent' : cat
        const sel = (pv[key] ?? current) === it.id; const owned = accent ? true : itemOwned(g, cat, it.id); const lock = accent ? null : itemLockReason(g, cat, it.id, model.family)
        const dis = !!lock && !owned
        return (
          <button key={it.id} className={'item' + (dis || !owned ? ' locked' : '')} role="option" aria-selected={sel} aria-pressed={sel} aria-label={`${it.name}${owned ? '' : ', locked'}`} onClick={() => { if (lock && !owned) { setErr(lock); return } preview(key as CosCat | 'accent', it.id) }}>
            {it.color ? <div className="sw" style={{ background: it.color }} /> : <div className="sw" style={{ display: 'grid', placeItems: 'center', background: '#2d3266', fontSize: 22 }}>{cat === 'wheel' ? '🛞' : cat === 'spoiler' ? '🪽' : cat === 'decal' ? '🏷️' : cat === 'livery' ? '🎨' : cat === 'kit' ? '🧰' : cat === 'conversion' ? '🔧' : '◻️'}</div>}
            <div>{it.name}</div>
            {!owned && !lock && <div className="price">{money(it.price)}</div>}
            {lock && !owned && <div className="price" style={{ color: 'var(--mut)' }}>{lock}</div>}
            {!owned && <span className="lock" aria-hidden>🔒</span>}
          </button>
        )
      })}
    </div>
  )
  const pick = (name: string, def: string, opts: [string, string][]) => (
    <div className="seg" style={{ marginBottom: 8 }}>{opts.map(([id, label]) => <button key={id} aria-pressed={(sub[name] ?? def) === id} onClick={() => setSub(s => ({ ...s, [name]: id }))}>{label}</button>)}</div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      {/* hero: the Launchpad garage reference, adapted to portrait */}
      <div className="hero">
        <CarStage family={model.family} cos={shown} scene="garage" reduced={g.settings.reducedMotion} />
        <div className="overlay">
          <button className="rating-card" onClick={() => setExpand(e => !e)} aria-expanded={expand} aria-label="Car rating and stats">
            <div className="row between"><span style={{ fontSize: 12, color: 'var(--mut)' }}>Car Rating</span><span aria-hidden>{expand ? '▴' : '▾'}</span></div>
            <div className="big">{rt}</div>
            {!expand && <Stat6 stats={stats} base={base} compact />}
            {expand && <Stat6 stats={stats} base={base} />}
          </button>
          <div className="badge-base">{g.cars[0]?.id === car.id ? 'Base Car' : model.name}</div>
        </div>
      </div>

      <div style={{ padding: '0 12px' }}>
        <div className="muted-note" style={{ textAlign: 'center', margin: '2px 0 6px' }}>{model.name} · {model.blurb}. Drag to rotate, pinch to zoom, double tap to reset.</div>
        <div className="tabs" role="tablist" aria-label="Customize">{TABS.map(t => <button key={t.id} className="tab" role="tab" aria-selected={tab === t.id} onClick={() => { setTab(t.id); setErr('') }}><span aria-hidden>{t.ic}</span>{t.label}</button>)}</div>

        {tab === 'cars' && (
          <div className="items" role="listbox" aria-label="Cars">
            {CARS.map(c => { const own = g.cars.find(o => o.modelId === c.id); const act = own?.id === car.id; return (
              <button key={c.id} className={'item carslot' + (own ? '' : ' locked')} role="option" aria-selected={act} aria-pressed={act} onClick={() => { if (own) actions.setActive(own.id); else setBuyCar(c.id) }}>
                <CarIcon family={c.family} color={own ? own.cosmetics.paint : '#7b82ad'} size={92} title={c.name} />
                <div>{c.name}</div>
                {own ? <div className="price" style={{ color: act ? 'var(--green)' : 'var(--mut)' }}>{act ? 'Selected' : 'Owned'}</div> : <div className="price">{money(ECON.carPrice)}</div>}
                {!own && <span className="lock" aria-hidden>🔒</span>}
              </button>) })}
          </div>
        )}
        {tab === 'paint' && (<>
          {pick('paint', 'body', [['body', 'Body'], ['accent', 'Accent'], ['finish', 'Finish']])}
          {(sub.paint ?? 'body') === 'body' && <ItemRow cat="paint" items={CATALOG.paint} current={car.cosmetics.paint} />}
          {sub.paint === 'accent' && <ItemRow cat="paint" items={ACCENT_CATALOG} current={car.cosmetics.accent} accent />}
          {sub.paint === 'finish' && <ItemRow cat="finish" items={CATALOG.finish} current={car.cosmetics.finish} />}
        </>)}
        {tab === 'decals' && (<>
          {pick('decals', 'decal', [['decal', 'Decals'], ['livery', 'Liveries']])}
          {(sub.decals ?? 'decal') === 'decal' ? <ItemRow cat="decal" items={CATALOG.decal} current={car.cosmetics.decal} /> : <ItemRow cat="livery" items={CATALOG.livery} current={car.cosmetics.livery} />}
          <div className="muted-note" style={{ marginTop: 6 }}>Decals and liveries use your Accent color.</div>
        </>)}
        {tab === 'wheels' && (<>
          {pick('wheels', 'wheel', [['wheel', 'Wheel style'], ['rim', 'Rim color']])}
          {(sub.wheels ?? 'wheel') === 'wheel' ? <ItemRow cat="wheel" items={CATALOG.wheel} current={car.cosmetics.wheel} /> : <ItemRow cat="rim" items={CATALOG.rim} current={car.cosmetics.rim} />}
        </>)}
        {tab === 'spoiler' && <ItemRow cat="spoiler" items={CATALOG.spoiler} current={car.cosmetics.spoiler} />}
        {tab === 'kit' && (<>
          {pick('kit', 'kit', [['kit', 'Body kits'], ['conversion', 'Conversion kits']])}
          {(sub.kit ?? 'kit') === 'kit' ? <ItemRow cat="kit" items={CATALOG.kit} current={car.cosmetics.kit} /> : (<>
            <ItemRow cat="conversion" items={CATALOG.conversion.filter(c => !c.families || c.families.includes(model.family))} current={car.cosmetics.conversion} />
            {car.cosmetics.conversion !== 'none' && <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => { actions.restoreBody(car.id); setPv(p => { const n = { ...p }; delete n.conversion; return n }) }}>↩ Restore original body (free)</button>}
          </>)}
          <div className="muted-note" style={{ marginTop: 6 }}>Standard kits keep your car's shape. Conversion kits can change its silhouette but never its stats.</div>
        </>)}
        {tab === 'parts' && (
          <div className="panel flat" style={{ borderRadius: '0 14px 14px 14px' }}>
            <div className="list">{UPGRADES.map(u => { const t = car.upgrades[u.id] ?? 0; return (
              <div className="row" key={u.id}><div className="grow"><div>{u.name}</div><div className="sub">{u.desc}</div></div><div className="chip y">{t === 0 ? 'Stock' : `Tier ${t}`}</div></div>) })}</div>
            <button className="btn blue block" style={{ marginTop: 10 }} onClick={() => setUpg(true)}>Open upgrades</button>
          </div>
        )}
        <div className="err" role="alert" style={{ marginTop: 6 }}>{err}</div>
        <div className="row" style={{ marginTop: 4 }}>
          <button className="btn ghost sm" onClick={() => { actions.resetToStock(car.id); setPv({}); pushToast('Reset to stock look') }}>Reset to stock</button>
          <button className="btn ghost sm" onClick={() => { const r = actions.saveLoadout(car.id); if (!r.ok) setErr(r.error); else pushToast('Look saved') }}>Save look</button>
          {car.loadouts.map((_, i) => <button key={i} className="btn ghost sm" onClick={() => actions.applyLoadout(car.id, i)} aria-label={`Apply saved look ${i + 1}`}>Look {i + 1}</button>)}
        </div>
      </div>

      {changes.length > 0 && (
        <div className="footer-act" style={{ position: 'sticky', bottom: 64, background: '#0e1022', borderTop: '1px solid var(--line)' }}>
          <button className="btn ghost" onClick={() => { setPv({}); setErr('') }}>Cancel</button>
          <button className="btn green grow" onClick={apply}>{needBuy.length ? `Buy & equip${cost ? ` · ${money(cost)}` : ''}` : `Equip ${changes.length} change${changes.length > 1 ? 's' : ''}`}</button>
        </div>
      )}
      <div style={{ flex: 1 }} />
      <div className="footer-act">
        <button className="btn blue" style={{ flex: '0 0 38%' }} onClick={() => setUpg(true)}>⬆ Upgrade</button>
        <button className="btn primary grow big" style={{ minHeight: 56 }} onClick={quickRace}>🏁 Race Now ›</button>
      </div>

      {upg && <UpgradeModal onClose={() => setUpg(false)} />}
      {buyCar && <BuyCarModal id={buyCar} g={g} onClose={() => setBuyCar(null)} />}
      {conv && (
        <Modal onClose={() => setConv(null)} center>
          <h2>Change your car's shape?</h2>
          <p className="sub">The <b>{findItem('conversion', conv)?.name}</b> conversion alters the silhouette of your {model.name}. It is cosmetic only, and you can restore the original body for free at any time.</p>
          <div className="row"><button className="btn ghost grow" onClick={() => setConv(null)}>Keep original</button><button className="btn primary grow" onClick={() => { setPv(p => ({ ...p, conversion: conv })); setConv(null) }}>Preview it</button></div>
        </Modal>
      )}
      <div style={{ display: 'none' }}>{STAT_KEYS.length}{rating(base)}</div>
    </div>
  )
}

function UpgradeModal({ onClose }: { onClose: () => void }) {
  const g = useGame(); const car = activeCar(g); const model = carById(car.modelId); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const stats = derivedStats(car)
  return (
    <Modal onClose={onClose}>
      <div className="row between"><h2 style={{ margin: 0 }}>Upgrades · {model.name}</h2><button className="btn ghost sm" onClick={onClose}>Close</button></div>
      <div className="row between" style={{ margin: '8px 0' }}><span className="sub">Car Rating</span><b style={{ color: 'var(--yellow)', fontSize: 22 }}>{carRating(car)}</b></div>
      <div className="list">
        {UPGRADES.map(u => {
          const tier = car.upgrades[u.id] ?? 0; const max = tier >= u.costs.length; const cost = max ? 0 : u.costs[tier]
          const after = { ...stats }; if (!max) for (const k of STAT_KEYS) after[k] += u.gains[k] ?? 0
          const can = g.credits >= cost
          return (
            <div className="panel flat" key={u.id}>
              <div className="row between"><div><b>{u.name}</b> <span className="chip y">{tier}/{u.costs.length}</span><div className="sub">{u.desc}</div></div></div>
              <div className="row" style={{ gap: 6, margin: '6px 0' }}>{Array.from({ length: u.costs.length }, (_, i) => <i key={i} style={{ flex: 1, height: 8, borderRadius: 6, background: i < tier ? 'var(--yellow)' : '#10122a' }} />)}</div>
              {!max && <div className="sub">Next: {(Object.keys(u.gains) as (keyof typeof u.gains)[]).map(k => `${k === 'topSpeed' ? 'Top Speed' : k === 'accel' ? 'Acceleration' : (k as string)[0].toUpperCase() + (k as string).slice(1)} ${stats[k!]} → ${after[k!]}`).join(' · ')}</div>}
              <button className="btn blue block sm" style={{ marginTop: 8 }} disabled={max} aria-disabled={max || !can}
                onClick={() => { const r = actions.buyUpgrade(car.id, u.id); setMsg(r.ok ? { ok: true, t: `${u.name} upgraded` } : { ok: false, t: r.error }) }}>
                {max ? 'Maxed' : `Upgrade · ${money(cost)}${can ? '' : ' (not enough)'}`}
              </button>
            </div>
          )
        })}
      </div>
      <div className="err" role="alert" style={{ color: msg?.ok ? 'var(--green)' : undefined }}>{msg?.t}</div>
    </Modal>
  )
}

function BuyCarModal({ id, g, onClose }: { id: string; g: State; onClose: () => void }) {
  const m = carById(id); const [err, setErr] = useState(''); const canSwap = !!g.profile && !g.profile.freeSwapUsed && g.stats.races === 0
  return (
    <Modal onClose={onClose} center>
      <div className="row"><CarIcon family={m.family} size={110} /><div><h2 style={{ margin: 0 }}>{m.name}</h2><div className="sub">{m.blurb}</div></div></div>
      <div style={{ margin: '10px 0' }}><Stat6 stats={m.base} /></div>
      <div className="muted-note">Every car starts at Car Rating {rating(m.base)}. This one is a different body shape with its own upgrades and looks.</div>
      <div className="stack" style={{ marginTop: 10 }}>
        {canSwap && <button className="btn green block" onClick={() => { const r = actions.swapStarter(id); if (r.ok) { pushToast(`Starter swapped to ${m.name}`); onClose() } else setErr(r.error) }}>Swap my starter (free, one time)</button>}
        <button className="btn primary block" onClick={() => { const r = actions.buyCar(id); if (r.ok) { pushToast(`${m.name} added to your garage`); onClose() } else setErr(r.error) }}>Buy as extra car · 🪙 3,500</button>
        <div className="err" role="alert">{err}</div>
        <button className="btn ghost block" onClick={onClose}>Not now</button>
      </div>
    </Modal>
  )
}
