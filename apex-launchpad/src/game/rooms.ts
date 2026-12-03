/**
 * Event rooms and lobbies.
 * HONEST SCOPE: rooms live in this browser's localStorage (one saved profile per browser). It is NOT an online
 * service and has no second human player. Other racers are bots. Up to 25 participants are supported in a
 * lobby and in the simulation; the 3D race view renders every car merged to ~8 draw calls so 25 stays smooth.
 */
import { useSyncExternalStore } from 'react'
import { CARS, rating, type Stats } from '../data/cars'
import { CATALOG } from '../data/cosmetics'
import { UPGRADES } from '../data/upgrades'
import { STAT_KEYS } from '../data/cars'
import { makeRng, hashString } from './rng'
import { defaultCosmetics, type Cosmetics, type OwnedCar, derivedStats, ratingBand } from './garage'
import type { Entrant } from './sim'

export const MAX_PLAYERS = 25
export interface Participant { id: string; name: string; isBot: boolean; modelId: string; upgrades: Record<string, number>; cos: Cosmetics; rating: number; ready: boolean; team?: number; skill: number }
export interface Room {
  code: string; hostId: string; trackId: string; laps: number; maxPlayers: number; isPublic: boolean; teamMode: boolean; autoBalance: boolean
  band: string | null; title: string; participants: Participant[]; status: 'lobby' | 'racing' | 'done'; seed: number; createdAt: number; demo?: boolean
}
export const TEAMS = [{ name: 'Blaze', color: '#ff7a1a' }, { name: 'Frost', color: '#3ad0ff' }]
const KEY = 'apex-rooms-v1'
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const norm = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '')

function read(): Record<string, Room> { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }
let cache = read(); const subs = new Set<() => void>()
function write(next: Record<string, Room>) { cache = next; try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* ignore */ } subs.forEach(f => f()) }
if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === KEY) { cache = read(); subs.forEach(f => f()) } })
export function useRooms() { return useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => cache) }
export const allRooms = () => cache
export const getRoom = (code: string) => cache[norm(code)] ?? null

const BOT_NAMES = ['NitroNova', 'DriftKing', 'ApexAda', 'TurboTess', 'SlipStream', 'GridGhost', 'PitPanda', 'RubberRex', 'VelocityVi', 'ChicaneChad', 'HairpinHal', 'LapLynx', 'BoostBea', 'CornerCal', 'DownforceDi', 'ThrottleTom', 'OvertakeOli', 'ClutchKai', 'ApexAmy', 'RedlineRu', 'SprintSam', 'TorqueTia', 'DraftDan', 'PoleParker', 'FlatOutFin', 'KerbKat', 'SlickSid']
export const botName = (i: number) => BOT_NAMES[i % BOT_NAMES.length]

export function makeBot(seed: number, targetRating?: number): Participant {
  const rng = makeRng(seed); const car = CARS[rng.int(4)]
  const cos: Cosmetics = { ...defaultCosmetics(), paint: CATALOG.paint[rng.int(10)].id, accent: CATALOG.paint[rng.int(10)].id, finish: (['matte', 'gloss', 'metallic'] as const)[rng.int(3)], wheel: CATALOG.wheel[rng.int(6)].id, rim: CATALOG.rim[rng.int(5)].id, spoiler: CATALOG.spoiler[rng.int(6)].id, decal: CATALOG.decal[rng.int(5)].id, kit: rng.next() < 0.3 ? CATALOG.kit[1 + rng.int(2)].id : 'stock' }
  const upgrades: Record<string, number> = {}; const want = targetRating ? Math.max(0, Math.round((targetRating - 250) / 2)) : rng.int(9)
  for (let i = 0, left = want; left > 0 && i < 60; i++) { const u = UPGRADES[rng.int(UPGRADES.length)]; if ((upgrades[u.id] ?? 0) < 5) { upgrades[u.id] = (upgrades[u.id] ?? 0) + 1; left-- } }
  const owned = { modelId: car.id, upgrades } as OwnedCar
  return { id: 'bot' + seed, name: BOT_NAMES[seed % BOT_NAMES.length] + (seed % 7 === 0 ? '' : ''), isBot: true, modelId: car.id, upgrades, cos, rating: rating(derivedStats(owned)), ready: true, skill: (rng.next() - 0.5) * 0.02 }
}
export function humanFrom(id: string, name: string, car: OwnedCar): Participant {
  return { id, name, isBot: false, modelId: car.modelId, upgrades: car.upgrades, cos: car.cosmetics, rating: rating(derivedStats(car)), ready: false, skill: 0 }
}
export const bandOf = (r: number) => ratingBand(r)
export const entrantOf = (p: Participant, teamTint?: string): Entrant => {
  const m = CARS.find(c => c.id === p.modelId)!; const st: Stats = { ...m.base }
  for (const u of UPGRADES) for (const k of STAT_KEYS) st[k] += (u.gains[k] ?? 0) * (p.upgrades[u.id] ?? 0)
  return { id: p.id, name: p.name, team: p.team, carName: m.name, family: m.family, stats: st, rating: rating(st), paint: p.cos.paint, skill: p.skill, isPlayer: false, ...(teamTint ? {} : {}) }
}

type R<T = void> = { ok: true; value: T } | { ok: false; error: string }
const bad = (error: string): R<never> => ({ ok: false, error })

function newCode(): string { const rng = makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0); let c = ''; do { c = Array.from({ length: 5 }, () => ALPHA[rng.int(ALPHA.length)]).join('') } while (cache[c]); return c }

export function createRoom(o: { host: Participant; trackId: string; laps: number; maxPlayers: number; isPublic: boolean; teamMode: boolean; band: string | null; autoBalance: boolean; title?: string }): Room {
  const code = newCode(); host(o.host)
  const room: Room = { code, hostId: o.host.id, trackId: o.trackId, laps: o.laps, maxPlayers: Math.min(MAX_PLAYERS, Math.max(2, o.maxPlayers)), isPublic: o.isPublic, teamMode: o.teamMode, autoBalance: o.autoBalance, band: o.band, title: o.title ?? `${o.host.name}'s event`, participants: [o.host], status: 'lobby', seed: (Math.random() * 2 ** 31) >>> 0, createdAt: Date.now() }
  write({ ...cache, [code]: room }); return room
}
function host(p: Participant) { p.ready = true }

export function joinRoom(code: string, p: Participant): R<Room> {
  const c = norm(code); if (c.length < 4) return bad('Enter the full room code')
  const room = cache[c]; if (!room) return bad(`No event found for code ${c}`)
  if (room.participants.some(x => x.id === p.id)) return bad('You are already in this event')
  if (room.status !== 'lobby') return bad('This race has already started')
  if (room.participants.length >= room.maxPlayers) return bad(`This event is full (${room.maxPlayers}/${room.maxPlayers})`)
  if (room.band && !room.autoBalance && bandOf(p.rating) !== room.band) return bad(`This event is for Car Rating ${room.band}. Your car is ${p.rating}.`)
  const next: Room = { ...room, participants: [...room.participants, { ...p, ready: false }] }
  write({ ...cache, [c]: next }); return { ok: true, value: next }
}
export function leaveRoom(code: string, pid: string) {
  const room = cache[code]; if (!room) return
  const rest = room.participants.filter(p => p.id !== pid)
  const humans = rest.filter(p => !p.isBot)
  if (!humans.length) { const n = { ...cache }; delete n[code]; write(n); return }
  let hostId = room.hostId
  if (hostId === pid) { hostId = humans[0].id }   // host departure: hand the room to the next human
  write({ ...cache, [code]: { ...room, hostId, participants: rest.map(p => p.id === hostId ? { ...p, ready: true } : p) } })
}
export function patchRoom(code: string, f: (r: Room) => Room) { const r = cache[code]; if (r) write({ ...cache, [code]: f(r) }) }
export function setReady(code: string, pid: string, ready: boolean) { patchRoom(code, r => ({ ...r, participants: r.participants.map(p => p.id === pid ? { ...p, ready } : p) })) }
export function addBots(code: string, n: number, nearRating?: number): number {
  let added = 0
  patchRoom(code, r => {
    const out = [...r.participants]; let seed = (Date.now() % 100000) + out.length * 13
    while (added < n && out.length < r.maxPlayers) {
      const b = makeBot(seed++, r.autoBalance || r.band ? nearRating : undefined)
      while (out.some(x => x.name === b.name)) b.name = botName(seed++) + Math.floor(seed % 90)
      out.push(b); added++
    }
    return { ...r, participants: out }
  }); return added
}
export function removeBot(code: string, id: string) { patchRoom(code, r => ({ ...r, participants: r.participants.filter(p => p.id !== id) })) }
export function setTrack(code: string, trackId: string) { patchRoom(code, r => ({ ...r, trackId })) }

/** Split into two teams balanced by rating (greedy snake) with a body-family spread tiebreak. */
export function assignTeams(ps: Participant[]): Participant[] {
  const sorted = [...ps].sort((a, b) => b.rating - a.rating); const sums = [0, 0]; const fam: Record<number, Record<string, number>> = { 0: {}, 1: {} }
  const out: Participant[] = []
  for (const p of sorted) {
    const f = CARS.find(c => c.id === p.modelId)!.family
    const cnt = [out.filter(x => x.team === 0).length, out.filter(x => x.team === 1).length]
    let t = cnt[0] < cnt[1] ? 0 : cnt[1] < cnt[0] ? 1 : sums[0] < sums[1] ? 0 : sums[0] > sums[1] ? 1 : ((fam[0][f] ?? 0) <= (fam[1][f] ?? 0) ? 0 : 1)
    if (Math.abs(cnt[0] - cnt[1]) > 1) t = cnt[0] < cnt[1] ? 0 : 1
    sums[t] += p.rating; fam[t][f] = (fam[t][f] ?? 0) + 1; out.push({ ...p, team: t })
  }
  return ps.map(p => out.find(o => o.id === p.id)!)
}
export function startRoom(code: string, pid: string): R<Room> {
  const r = cache[code]; if (!r) return bad('Event not found'); if (r.hostId !== pid) return bad('Only the host can start the race')
  if (r.participants.length < 2) return bad('Add at least one more racer (try Fill with bots)')
  const waiting = r.participants.filter(p => !p.isBot && !p.ready && p.id !== r.hostId)
  if (waiting.length) return bad(`Waiting for ${waiting.map(w => w.name).join(', ')} to ready up`)
  const ps = r.teamMode ? assignTeams(r.participants) : r.participants
  const n: Room = { ...r, participants: ps, status: 'racing', seed: (Math.random() * 2 ** 31) >>> 0 }
  write({ ...cache, [code]: n }); return { ok: true, value: n }
}
export function closeRoom(code: string) { patchRoom(code, r => ({ ...r, status: 'lobby', participants: r.participants.map(p => (p.isBot ? p : { ...p, ready: p.id === r.hostId })) })) }
export function deleteRoom(code: string) { const n = { ...cache }; delete n[code]; write(n) }

/** Seeded demo community events so the Events list is never empty. They create a bot-filled lobby on join. */
export interface DemoEvent { id: string; title: string; trackId: string; laps: number; players: number; max: number; teamMode: boolean; band: string | null }
export const DEMO_EVENTS: DemoEvent[] = [
  { id: 'demo-city', title: 'Rookie Sprint', trackId: 'city', laps: 3, players: 8, max: 12, teamMode: false, band: null },
  { id: 'demo-coast', title: 'Coastal Cup (Teams)', trackId: 'coast', laps: 3, players: 10, max: 16, teamMode: true, band: null },
  { id: 'demo-grid25', title: 'Community Grand Prix', trackId: 'city', laps: 2, players: 18, max: 25, teamMode: false, band: null },
]
export function joinDemo(d: DemoEvent, p: Participant): Room {
  const room = createRoom({ host: { ...makeBot(hashString(d.id) % 9999), name: 'EventBot' }, trackId: d.trackId, laps: d.laps, maxPlayers: d.max, isPublic: true, teamMode: d.teamMode, band: d.band, autoBalance: true, title: d.title })
  patchRoom(room.code, r => ({ ...r, demo: true, hostId: p.id }))
  addBots(room.code, d.players - 1); const j = joinRoom(room.code, p); if (j.ok) patchRoom(room.code, r => ({ ...r, hostId: p.id, participants: r.participants.filter(x => x.id !== room.hostId || x.id === p.id).map(x => x.id === p.id ? { ...x, ready: true } : x) }))
  return getRoom(room.code)!
}
