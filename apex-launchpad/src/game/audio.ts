/**
 * Sound system: everything is synthesised with WebAudio, so there are no audio files to download or license.
 *
 *   engine   : two detuned oscillators + a sub, low-pass filtered. Pitch follows speed, brightness follows throttle.
 *   road     : filtered noise that grows with speed (tyre/road roar). Squeals when braking hard.
 *   boost    : a rising whoosh layered over the engine.
 *   events   : countdown beeps, start tone, lap, final lap, overtake, defend, encounter win/loss, Signal alert + reaction
 *              tiers, pit, finish, podium fanfare, menu click/confirm/back/error.
 *   music    : a small step-sequencer (bass, arpeggio, hats, pad) with a calm menu mode and a driving race mode that
 *              gets busier on the final lap.
 *
 * MUSIC and SFX have separate volume sliders (Settings). Browsers only allow audio after a user gesture, so
 * everything starts on the first tap/key press.
 */
type Mode = 'off' | 'menu' | 'race'
interface Vol { master: boolean; music: number; sfx: number }

let ctx: AudioContext | null = null
let master: GainNode, musicBus: GainNode, sfxBus: GainNode, noiseBuf: AudioBuffer
const vol: Vol = { master: true, music: 0.5, sfx: 0.8 }

function ensure(): AudioContext | null {
  if (ctx) return ctx
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    ctx = new AC(); master = ctx.createGain(); musicBus = ctx.createGain(); sfxBus = ctx.createGain()
    musicBus.connect(master); sfxBus.connect(master)
    const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination)
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    applyVol(); return ctx
  } catch { return null }
}
function applyVol() { if (!ctx) return; const t = ctx.currentTime; master.gain.setTargetAtTime(vol.master ? 0.9 : 0, t, 0.03); musicBus.gain.setTargetAtTime(vol.music * 0.5, t, 0.05); sfxBus.gain.setTargetAtTime(vol.sfx, t, 0.03) }
export function setVolumes(v: Partial<Vol>) { Object.assign(vol, v); applyVol() }
/** Call from a user gesture (tap/key) so browsers allow sound. Safe to call many times. */
export function unlockAudio() { const c = ensure(); if (c && c.state === 'suspended') void c.resume() }
if (typeof window !== 'undefined') { for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, unlockAudio, { passive: true }) }

// ------------------------------------------------------------------ helpers
function tone(freq: number, dur: number, o: { type?: OscillatorType; vol?: number; to?: number; at?: number; bus?: GainNode; attack?: number } = {}) {
  const c = ensure(); if (!c || c.state !== 'running') return
  const t0 = c.currentTime + (o.at ?? 0); const osc = c.createOscillator(), g = c.createGain()
  osc.type = o.type ?? 'sine'; osc.frequency.setValueAtTime(freq, t0); if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur)
  const v = o.vol ?? 0.2; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + (o.attack ?? 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(g); g.connect(o.bus ?? sfxBus); osc.start(t0); osc.stop(t0 + dur + 0.05)
}
function noise(dur: number, o: { freq?: number; q?: number; vol?: number; type?: BiquadFilterType; to?: number; at?: number } = {}) {
  const c = ensure(); if (!c || c.state !== 'running') return
  const t0 = c.currentTime + (o.at ?? 0); const src = c.createBufferSource(); src.buffer = noiseBuf; const f = c.createBiquadFilter(), g = c.createGain()
  f.type = o.type ?? 'bandpass'; f.frequency.setValueAtTime(o.freq ?? 1200, t0); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + dur); f.Q.value = o.q ?? 1
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(o.vol ?? 0.2, t0 + Math.min(0.05, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  src.connect(f); f.connect(g); g.connect(sfxBus); src.start(t0); src.stop(t0 + dur + 0.05)
}

// ------------------------------------------------------------------ sound effects
export const sfx = {
  click() { tone(520, 0.06, { type: 'triangle', vol: 0.12 }) },
  confirm() { tone(523, 0.08, { type: 'triangle', vol: 0.14 }); tone(784, 0.12, { type: 'triangle', vol: 0.14, at: 0.07 }) },
  back() { tone(440, 0.08, { type: 'triangle', vol: 0.12 }); tone(330, 0.1, { type: 'triangle', vol: 0.1, at: 0.06 }) },
  error() { tone(180, 0.18, { type: 'sawtooth', vol: 0.12, to: 120 }) },
  buy() { tone(660, 0.07, { type: 'square', vol: 0.08 }); tone(880, 0.07, { type: 'square', vol: 0.08, at: 0.07 }); tone(1320, 0.14, { type: 'square', vol: 0.08, at: 0.14 }) },
  countdown() { tone(440, 0.22, { type: 'square', vol: 0.12 }) },
  start() { tone(880, 0.55, { type: 'square', vol: 0.15 }); noise(0.4, { freq: 800, to: 3000, vol: 0.15 }) },
  lap() { tone(740, 0.08, { type: 'triangle', vol: 0.14 }); tone(988, 0.14, { type: 'triangle', vol: 0.14, at: 0.08 }) },
  finalLap() { for (let i = 0; i < 3; i++) tone(880, 0.08, { type: 'square', vol: 0.1, at: i * 0.12 }) },
  overtake() { noise(0.35, { freq: 400, to: 3200, q: 1.5, vol: 0.22 }); tone(300, 0.3, { type: 'sawtooth', vol: 0.06, to: 700 }) },
  passed() { noise(0.3, { freq: 2600, to: 500, q: 1.5, vol: 0.14 }) },
  defend() { tone(120, 0.2, { type: 'sine', vol: 0.3, to: 60 }); noise(0.15, { freq: 300, vol: 0.2, type: 'lowpass' }) },
  encounterWin() { tone(660, 0.1, { type: 'sawtooth', vol: 0.1 }); tone(990, 0.2, { type: 'sawtooth', vol: 0.1, at: 0.09 }) },
  encounterLose() { tone(300, 0.25, { type: 'sawtooth', vol: 0.1, to: 150 }) },
  challenge() { tone(600, 0.05, { type: 'square', vol: 0.1 }); tone(600, 0.05, { type: 'square', vol: 0.1, at: 0.09 }) },
  signal() { tone(1200, 0.1, { type: 'square', vol: 0.14 }); tone(1200, 0.1, { type: 'square', vol: 0.14, at: 0.14 }) },
  signalPerfect() { tone(1046, 0.1, { type: 'triangle', vol: 0.18 }); tone(1568, 0.25, { type: 'triangle', vol: 0.18, at: 0.08 }) },
  signalGood() { tone(880, 0.16, { type: 'triangle', vol: 0.15 }) },
  boost() { noise(0.7, { freq: 500, to: 4500, q: 0.8, vol: 0.3 }); tone(160, 0.7, { type: 'sawtooth', vol: 0.1, to: 420 }) },
  pit() { noise(0.25, { freq: 1800, q: 4, vol: 0.2 }); noise(0.25, { freq: 1800, q: 4, vol: 0.2, at: 0.35 }) },
  fragment() { tone(1318, 0.07, { type: 'sine', vol: 0.13 }); tone(1760, 0.12, { type: 'sine', vol: 0.13, at: 0.06 }) },
  finish() { for (const [i, f] of [523, 659, 784, 1046].entries()) tone(f, 0.22, { type: 'square', vol: 0.12, at: i * 0.11 }) },
  podium() { for (const [i, f] of [523, 659, 784, 659, 784, 1046, 1318].entries()) tone(f, 0.26, { type: 'triangle', vol: 0.2, at: i * 0.13 }); noise(0.9, { freq: 6000, type: 'highpass', vol: 0.08, at: 0.9 }) },
  victory() { sfx.podium(); for (const [i, f] of [392, 523, 659, 784].entries()) tone(f, 0.5, { type: 'sawtooth', vol: 0.05, at: 0.9 + i * 0.05 }) },
}

// ------------------------------------------------------------------ engine + road (continuous)
let eng: { o1: OscillatorNode; o2: OscillatorNode; sub: OscillatorNode; f: BiquadFilterNode; g: GainNode; rn: AudioBufferSourceNode; rf: BiquadFilterNode; rg: GainNode; sq: AudioBufferSourceNode; sf: BiquadFilterNode; sg: GainNode; bw: AudioBufferSourceNode; bf: BiquadFilterNode; bg: GainNode } | null = null
export function engineStart() {
  const c = ensure(); if (!c || eng) return
  const o1 = c.createOscillator(), o2 = c.createOscillator(), sub = c.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square'; sub.type = 'sine'
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 3; const g = c.createGain(); g.gain.value = 0
  const mix = c.createGain(); mix.gain.value = 0.5; o1.connect(mix); o2.connect(mix); sub.connect(mix); mix.connect(f); f.connect(g); g.connect(sfxBus)
  const loop = (): [AudioBufferSourceNode, BiquadFilterNode, GainNode] => { const s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const bf = c.createBiquadFilter(); bf.type = 'bandpass'; const bg = c.createGain(); bg.gain.value = 0; s.connect(bf); bf.connect(bg); bg.connect(sfxBus); s.start(); return [s, bf, bg] }
  const [rn, rf, rg] = loop(); rf.frequency.value = 500; rf.Q.value = 0.6
  const [sq, sf, sg] = loop(); sf.frequency.value = 2600; sf.Q.value = 6
  const [bw, bf, bg] = loop(); bf.frequency.value = 1500; bf.Q.value = 0.8
  o1.start(); o2.start(); sub.start(); eng = { o1, o2, sub, f, g, rn, rf, rg, sq, sf, sg, bw, bf, bg }
}
export function engineStop() {
  if (!eng || !ctx) return; const e = eng; eng = null; const t = ctx.currentTime
  e.g.gain.setTargetAtTime(0, t, 0.1); e.rg.gain.setTargetAtTime(0, t, 0.1); e.sg.gain.setTargetAtTime(0, t, 0.05); e.bg.gain.setTargetAtTime(0, t, 0.1)
  setTimeout(() => { for (const n of [e.o1, e.o2, e.sub, e.rn, e.sq, e.bw]) { try { n.stop() } catch { /* already stopped */ } } }, 500)
}
/** speed in m/s, throttle 0..1 (accelerating), braking 0..1, boost 0..1. Call every frame. */
export function engineUpdate(speed: number, throttle: number, braking: number, boost: number) {
  if (!ctx || !eng) return; const t = ctx.currentTime, k = 0.08
  const base = 48 + speed * 2.9 + boost * 30 // firing frequency, roughly rpm/60 * cylinders
  eng.o1.frequency.setTargetAtTime(base, t, k); eng.o2.frequency.setTargetAtTime(base * 1.005, t, k); eng.sub.frequency.setTargetAtTime(base * 0.5, t, k)
  eng.f.frequency.setTargetAtTime(500 + throttle * 1800 + speed * 22 + boost * 1500, t, k)
  eng.g.gain.setTargetAtTime(0.05 + throttle * 0.07 + Math.min(0.03, speed * 0.0006), t, k)
  eng.rf.frequency.setTargetAtTime(300 + speed * 14, t, 0.1); eng.rg.gain.setTargetAtTime(Math.min(0.1, speed * 0.002), t, 0.1)
  eng.sg.gain.setTargetAtTime(braking * 0.05, t, 0.04); eng.bf.frequency.setTargetAtTime(1200 + boost * 3000, t, 0.1); eng.bg.gain.setTargetAtTime(boost * 0.12, t, 0.08)
}

// ------------------------------------------------------------------ music
let mode: Mode = 'off'; let timer = 0; let step = 0; let nextT = 0; let intensity = 0
const SCALE = [0, 3, 5, 7, 10] // minor pentatonic
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12)
function playStep(m: Mode, i: number, t: number, inten: number) {
  const c = ctx!; const dt = t - c.currentTime
  const prog = [45, 41, 43, 40] // A, F, G, E (bass roots)
  const root = prog[Math.floor(i / 16) % 4]
  const at = Math.max(0, dt)
  if (m === 'menu') {
    if (i % 8 === 0) { for (const iv of [0, 7, 12]) tone(midi(root + 12 + iv), 1.6, { type: 'sine', vol: 0.05, at, bus: musicBus, attack: 0.3 }) }
    if (i % 4 === 2) tone(midi(root + 24 + SCALE[(i * 3) % 5]), 0.5, { type: 'triangle', vol: 0.04, at, bus: musicBus })
    return
  }
  // race: four-on-the-floor feel at 124 bpm (16th steps)
  if (i % 4 === 0) tone(110, 0.12, { type: 'sine', vol: 0.3, to: 45, at, bus: musicBus }) // kick
  if (i % 2 === 0) tone(midi(root), 0.18, { type: 'sawtooth', vol: 0.09 + inten * 0.03, at, bus: musicBus }) // bass
  if (i % 4 === 2 || inten > 0.5) { const c2 = ctx!.currentTime + at; void c2; noise(0.05, { freq: 7000, type: 'highpass', vol: 0.05 + inten * 0.03, at }) } // hat
  if (inten > 0.3 && i % 2 === 1) tone(midi(root + 24 + SCALE[(i * 7 + Math.floor(i / 16)) % 5]), 0.14, { type: 'square', vol: 0.035, at, bus: musicBus }) // arpeggio
  if (i % 16 === 0) for (const iv of [0, 7]) tone(midi(root + 12 + iv), 1.9, { type: 'triangle', vol: 0.04, at, bus: musicBus, attack: 0.1 }) // pad
}
function schedule() {
  if (!ctx || mode === 'off') return
  const stepLen = (mode === 'race' ? 60 / 124 : 60 / 70) / 4 * (mode === 'menu' ? 2 : 1)
  while (nextT < ctx.currentTime + 0.25) { if (ctx.state === 'running') playStep(mode, step, nextT, intensity); nextT += stepLen; step = (step + 1) % 64 }
}
export const music = {
  start(m: 'menu' | 'race') { const c = ensure(); if (!c) return; if (mode === m) return; mode = m; step = 0; nextT = c.currentTime + 0.1; if (!timer) timer = window.setInterval(schedule, 80) },
  stop() { mode = 'off'; if (timer) { clearInterval(timer); timer = 0 } },
  /** 0 calm .. 1 final-lap energy */
  setIntensity(x: number) { intensity = Math.max(0, Math.min(1, x)) },
}
export const audioReady = () => !!ctx && ctx.state === 'running'

/** Back-compat for older call sites. */
export function beep(freq = 660, ms = 120, vol = 0.05, type: OscillatorType = 'square') { tone(freq, ms / 1000, { type, vol: vol * 3 }) }
