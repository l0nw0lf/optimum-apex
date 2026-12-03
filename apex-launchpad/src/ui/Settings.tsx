import { useState } from 'react'
import { actions, useGame } from '../state/store'
import { Modal } from './ui'
import { useNav } from './nav'

export function Settings() {
  const g = useGame(); const { go } = useNav(); const [confirm, setConfirm] = useState(false)
  const Sw = ({ label, hint, k }: { label: string; hint: string; k: 'sound' | 'reducedMotion' }) => (
    <div className="row between"><div><div>{label}</div><div className="sub">{hint}</div></div><button className={'btn sm ' + (g.settings[k] ? 'green' : 'ghost')} role="switch" aria-checked={g.settings[k]} aria-label={label} onClick={() => actions.setSetting(k, !g.settings[k])}>{g.settings[k] ? 'On' : 'Off'}</button></div>
  )
  const Slider = ({ label, k }: { label: string; k: 'music' | 'sfx' }) => (<label className="stack" style={{ gap: 4 }}><span>{label} <b>{Math.round(g.settings[k] * 100)}%</b></span><input type="range" min={0} max={100} value={Math.round(g.settings[k] * 100)} onChange={e => actions.setSetting(k, Number(e.target.value) / 100)} aria-label={label} /></label>)
  const Tog = ({ label, hint, k }: { label: string; hint: string; k: 'lowFx' }) => (<div className="row between"><div><div>{label}</div><div className="sub">{hint}</div></div><button className={'btn sm ' + (g.settings[k] ? 'green' : 'ghost')} role="switch" aria-checked={g.settings[k]} aria-label={label} onClick={() => actions.setSetting(k, !g.settings[k])}>{g.settings[k] ? 'On' : 'Off'}</button></div>)
  return (
    <div className="pad stack">
      <h1>Settings</h1>
      <div className="panel stack"><Sw label="Sound" hint="Master switch for all audio" k="sound" /><Slider label="Music volume" k="music" /><Slider label="Effects volume (engine, boost, UI)" k="sfx" /><Tog label="Low effects (older phones)" hint="Fewer shadows and reflections for smoother racing" k="lowFx" /><Sw label="Reduce motion" hint="Stops auto-rotation and UI animation" k="reducedMotion" /></div>
      <div className="panel stack"><h2 style={{ margin: 0 }}>Help</h2><div className="sub">Cars drive themselves. Watch the race, and when a prompt appears pick an option. If you do nothing a sensible default is chosen. Build your car in the Garage, earn credits in races, and use a room code to join friends.</div><button className="btn ghost" onClick={() => { actions.finishTutorial(); go('home') }}>Replay welcome tips</button><button className="btn ghost" onClick={() => go('hub')}>About Optimum Racing</button></div>
      <div className="panel stack"><h2 style={{ margin: 0 }}>About this build</h2>
        <div className="kv"><span>Version</span><b>0.2 Optimum build</b></div>
        <div className="kv"><span>Saving</span><b>This device only</b></div>
        <div className="kv"><span>Accounts</span><b>Local profile, no sign-in (needs server)</b></div>
        <div className="kv"><span>Multiplayer</span><b>Local lobby + bots (real rooms need server)</b></div>
        <div className="kv"><span>Car rendering</span><b>Live 3D (WebGL), 4 separate models</b></div>
        <div className="muted-note">Progress is stored in your browser. Event rooms and join codes live on this device only, and other racers are bots. Races are simulated from a seed on your device; there is no server, so scores here are not shared online. Predictions are Coming Soon and not part of this build.</div>
      </div>
      <button className="btn red block" onClick={() => setConfirm(true)}>Reset all progress</button>
      {confirm && <Modal onClose={() => setConfirm(false)} center><h2>Reset everything?</h2><p className="sub">This deletes your profile, cars, coins and history on this device. It cannot be undone.</p><div className="row"><button className="btn ghost grow" onClick={() => setConfirm(false)}>Cancel</button><button className="btn red grow" onClick={() => { actions.resetAll(); setConfirm(false) }}>Reset</button></div></Modal>}
    </div>
  )
}
