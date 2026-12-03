/**
 * Optimum Racing server: accounts, server-issued race seeds, REPLAY-VERIFIED results/rewards, season leaderboards, teams,
 * and WebSocket event rooms (up to 25 humans). It runs the exact same simulation and reward code as the client
 * (src/game/sim.ts, src/data/economy.ts), so a result is only paid if the server reproduces it from the submitted action log.
 *
 * Run:  npx tsx server/index.ts      Env: PORT (8787), DB_PATH (./optimum.db), ALLOW_ORIGIN (* by default; set to your Vercel URL)
 * Deploy on any host with Node 22+ and a persistent disk for DB_PATH.
 */
import http from 'node:http'
import crypto from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { WebSocketServer, type WebSocket } from 'ws'
import { Race, type Entrant, type LoggedAction } from '../src/game/sim'
import { entrantOf, makeBot, type Participant } from '../src/game/rooms'
import { trackById, TRACKS } from '../src/data/tracks'
import { raceReward, seasonIdOf, ECON } from '../src/data/economy'
import { CARS } from '../src/data/cars'
import { UPGRADES } from '../src/data/upgrades'
import { defaultCosmetics } from '../src/game/garage'

const PORT = Number(process.env.PORT ?? 8787), ORIGIN = process.env.ALLOW_ORIGIN ?? '*'
const db = new DatabaseSync(process.env.DB_PATH ?? './optimum.db')
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, salt TEXT, hash TEXT, credits INTEGER DEFAULT 0, team_id INTEGER, created INTEGER, ip TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, created INTEGER);
CREATE TABLE IF NOT EXISTS races(id TEXT PRIMARY KEY, user_id INTEGER, track TEXT, seed INTEGER, laps INTEGER, field TEXT, started INTEGER, finished INTEGER DEFAULT 0, pos INTEGER, credits INTEGER, season_points INTEGER, season TEXT, best_lap REAL, total_time REAL);
CREATE TABLE IF NOT EXISTS teams(id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, owner INTEGER);
CREATE INDEX IF NOT EXISTS races_user ON races(user_id, finished);
`)
const q = <T = Record<string, unknown>>(sql: string, ...a: (string | number | null)[]) => db.prepare(sql).all(...a) as T[]
const run = (sql: string, ...a: (string | number | null)[]) => db.prepare(sql).run(...a)

const json = (res: http.ServerResponse, code: number, body: unknown) => { res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': ORIGIN, 'access-control-allow-headers': 'content-type,authorization', 'access-control-allow-methods': 'GET,POST,OPTIONS' }); res.end(JSON.stringify(body)) }
const readBody = (req: http.IncomingMessage) => new Promise<Record<string, unknown>>((ok, no) => { let d = ''; req.on('data', c => { d += c; if (d.length > 2e6) { no(new Error('too large')); req.destroy() } }); req.on('end', () => { try { ok(d ? JSON.parse(d) : {}) } catch { no(new Error('bad json')) } }) })
const hashPw = (pw: string, salt: string) => crypto.scryptSync(pw, salt, 32).toString('hex')

// simple per-IP rate limit (anti-abuse): 120 requests/min, 5 registrations/hour
const hits = new Map<string, number[]>()
const limited = (key: string, max: number, ms: number) => { const now = Date.now(); const a = (hits.get(key) ?? []).filter(t => now - t < ms); a.push(now); hits.set(key, a); return a.length > max }

function authed(req: http.IncomingMessage) {
  const t = (req.headers.authorization ?? '').replace('Bearer ', ''); if (!t) return null
  return q<{ id: number; name: string; team_id: number | null }>('SELECT u.id,u.name,u.team_id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?', t)[0] ?? null
}
const startOfDay = () => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d.getTime() }

function buildField(user: { id: number; name: string }, car: { modelId: string; upgrades: Record<string, number> }, seed: number, size: number): Participant[] {
  const model = CARS.find(c => c.id === car.modelId); if (!model) throw new Error('unknown car')
  const ups: Record<string, number> = {}; for (const u of UPGRADES) { const n = Math.max(0, Math.min(5, Math.floor(Number(car.upgrades?.[u.id] ?? 0)))); if (n) ups[u.id] = n }
  const me: Participant = { id: 'u' + user.id, name: user.name, isBot: false, modelId: model.id, upgrades: ups, cos: defaultCosmetics(), rating: 0, ready: true, skill: 0 }
  const meRating = entrantOf(me).rating; me.rating = meRating
  const names = new Set([me.name]); const bots: Participant[] = []
  for (let i = 0; i < size - 1; i++) { const b = makeBot(seed % 5000 + i * 17, meRating); while (names.has(b.name)) b.name += '7'; names.add(b.name); b.id = 'b' + i; bots.push(b) }
  return [me, ...bots]
}

async function handle(req: http.IncomingMessage, res: http.ServerResponse) {
  const ip = String(req.socket.remoteAddress ?? '?'); const url = new URL(req.url ?? '/', 'http://x'); const path = url.pathname
  if (req.method === 'OPTIONS') return json(res, 204, {})
  if (limited('all:' + ip, 120, 60_000)) return json(res, 429, { error: 'Too many requests' })
  try {
    if (path === '/api/health') return json(res, 200, { ok: true, tracks: TRACKS.length })
    if (path === '/api/register' && req.method === 'POST') {
      if (limited('reg:' + ip, Number(process.env.REG_LIMIT ?? 5), 3_600_000)) return json(res, 429, { error: 'Too many sign-ups from this address' })
      const b = await readBody(req); const name = String(b.name ?? '').trim(), pw = String(b.password ?? '')
      if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) return json(res, 400, { error: 'Name: 3-16 letters, numbers or _' })
      if (pw.length < 8) return json(res, 400, { error: 'Password needs 8+ characters' })
      if (q('SELECT 1 FROM users WHERE name=?', name).length) return json(res, 409, { error: 'That name is taken' })
      const salt = crypto.randomBytes(16).toString('hex'); run('INSERT INTO users(name,salt,hash,created,ip) VALUES(?,?,?,?,?)', name, salt, hashPw(pw, salt), Date.now(), ip)
      const id = q<{ id: number }>('SELECT id FROM users WHERE name=?', name)[0].id; const token = crypto.randomBytes(24).toString('hex'); run('INSERT INTO sessions VALUES(?,?,?)', token, id, Date.now())
      return json(res, 200, { token, name })
    }
    if (path === '/api/login' && req.method === 'POST') {
      if (limited('login:' + ip, 20, 600_000)) return json(res, 429, { error: 'Too many attempts' })
      const b = await readBody(req); const u = q<{ id: number; salt: string; hash: string; name: string }>('SELECT * FROM users WHERE name=?', String(b.name ?? ''))[0]
      if (!u || !crypto.timingSafeEqual(Buffer.from(hashPw(String(b.password ?? ''), u.salt)), Buffer.from(u.hash))) return json(res, 401, { error: 'Wrong name or password' })
      const token = crypto.randomBytes(24).toString('hex'); run('INSERT INTO sessions VALUES(?,?,?)', token, u.id, Date.now()); return json(res, 200, { token, name: u.name })
    }
    if (path === '/api/leaderboard/season' && req.method === 'GET') {
      const s = seasonIdOf(); return json(res, 200, { season: s, rows: q('SELECT u.name, SUM(r.season_points) pts, COUNT(*) races, SUM(r.pos=1) wins FROM races r JOIN users u ON u.id=r.user_id WHERE r.finished=1 AND r.season=? GROUP BY r.user_id ORDER BY pts DESC LIMIT 50', s) })
    }
    if (path === '/api/leaderboard/laps' && req.method === 'GET') {
      const t = url.searchParams.get('track') ?? 'city'; return json(res, 200, { track: t, rows: q('SELECT u.name, MIN(r.best_lap) best_lap FROM races r JOIN users u ON u.id=r.user_id WHERE r.finished=1 AND r.track=? AND r.best_lap>0 GROUP BY r.user_id ORDER BY best_lap LIMIT 50', t) })
    }
    if (path === '/api/teams' && req.method === 'GET') {
      const s = seasonIdOf(); return json(res, 200, { season: s, rows: q('SELECT t.name, COUNT(DISTINCT u.id) members, COALESCE(SUM(r.season_points),0) pts FROM teams t LEFT JOIN users u ON u.team_id=t.id LEFT JOIN races r ON r.user_id=u.id AND r.finished=1 AND r.season=? GROUP BY t.id ORDER BY pts DESC LIMIT 50', s) })
    }
    const me = authed(req); if (!me) return json(res, 401, { error: 'Sign in first' })
    if (path === '/api/me') { const u = q<{ credits: number; team_id: number | null }>('SELECT credits,team_id FROM users WHERE id=?', me.id)[0]; return json(res, 200, { name: me.name, ...u }) }
    if (path === '/api/team/create' && req.method === 'POST') {
      const b = await readBody(req); const name = String(b.name ?? '').trim(); if (!/^[A-Za-z0-9 _-]{3,20}$/.test(name)) return json(res, 400, { error: 'Team name: 3-20 characters' })
      if (me.team_id) return json(res, 409, { error: 'Leave your team first' }); if (q('SELECT 1 FROM teams WHERE name=?', name).length) return json(res, 409, { error: 'Team name taken' })
      run('INSERT INTO teams(name,owner) VALUES(?,?)', name, me.id); const id = q<{ id: number }>('SELECT id FROM teams WHERE name=?', name)[0].id; run('UPDATE users SET team_id=? WHERE id=?', id, me.id); return json(res, 200, { team: name })
    }
    if (path === '/api/team/join' && req.method === 'POST') {
      const b = await readBody(req); const t = q<{ id: number }>('SELECT id FROM teams WHERE name=?', String(b.name ?? ''))[0]; if (!t) return json(res, 404, { error: 'No such team' })
      if (q<{ n: number }>('SELECT COUNT(*) n FROM users WHERE team_id=?', t.id)[0].n >= 25) return json(res, 409, { error: 'Team is full (25)' })
      run('UPDATE users SET team_id=? WHERE id=?', t.id, me.id); return json(res, 200, { ok: true })
    }
    if (path === '/api/team/leave' && req.method === 'POST') { run('UPDATE users SET team_id=NULL WHERE id=?', me.id); return json(res, 200, { ok: true }) }
    if (path === '/api/race/start' && req.method === 'POST') {
      const b = await readBody(req); const track = TRACKS.find(t => t.id === b.trackId); if (!track) return json(res, 400, { error: 'Unknown track' })
      // anti-farming: at most 1 unfinished race, and a new one only 20 s after the last start
      const open = q<{ id: string; started: number }>('SELECT id,started FROM races WHERE user_id=? AND finished=0 ORDER BY started DESC LIMIT 1', me.id)[0]
      if (open && Date.now() - open.started < 20_000) return json(res, 429, { error: 'Finish or wait for your current race' })
      const seed = crypto.randomInt(1, 2 ** 31 - 1); const car = (b.car ?? {}) as { modelId: string; upgrades: Record<string, number> }
      const field = buildField(me, car, seed, 10); const id = crypto.randomBytes(8).toString('hex')
      run('INSERT INTO races(id,user_id,track,seed,laps,field,started) VALUES(?,?,?,?,?,?,?)', id, me.id, track.id, seed, 3, JSON.stringify(field), Date.now())
      return json(res, 200, { raceId: id, seed, trackId: track.id, laps: 3, participants: field })
    }
    if (path === '/api/race/finish' && req.method === 'POST') {
      const b = await readBody(req); const r = q<{ id: string; user_id: number; track: string; seed: number; laps: number; field: string; started: number; finished: number }>('SELECT * FROM races WHERE id=? AND user_id=?', String(b.raceId ?? ''), me.id)[0]
      if (!r) return json(res, 404, { error: 'Unknown race' }); if (r.finished) return json(res, 409, { error: 'Already submitted' })
      const log = (Array.isArray(b.log) ? b.log : []) as LoggedAction[]
      if (log.length > 400 || log.some(l => !l || l.car !== 'u' + me.id || typeof l.n !== 'number')) return json(res, 400, { error: 'Invalid action log' })
      const parts = JSON.parse(r.field) as Participant[]; const ents: Entrant[] = parts.map(p => ({ ...entrantOf(p), isPlayer: p.id === 'u' + me.id }))
      const rep = Race.replay(ents, { seed: r.seed, track: trackById(r.track), laps: r.laps, catchUp: true }, log)  // <- the proof: server re-runs the race
      const pos = rep.finishOrder.findIndex(c => c.e.id === 'u' + me.id) + 1; if (!pos) return json(res, 400, { error: 'Race did not finish' })
      const claimed = Number(b.pos); const verified = claimed === pos
      const racesToday = q<{ n: number }>('SELECT COUNT(*) n FROM races WHERE user_id=? AND finished=1 AND started>=?', me.id, startOfDay())[0].n
      const rw = raceReward({ pos, field: parts.length, difficulty: trackById(r.track).difficulty, racesToday })
      const tel = rep.telemetry('u' + me.id)
      run('UPDATE races SET finished=1,pos=?,credits=?,season_points=?,season=?,best_lap=?,total_time=? WHERE id=?', pos, rw.credits, rw.seasonPoints, seasonIdOf(), tel?.bestLap ?? 0, tel?.totalTime ?? 0, r.id)
      run('UPDATE users SET credits=credits+? WHERE id=?', rw.credits, me.id)
      return json(res, 200, { verified, pos, credits: rw.credits, xp: rw.xp, seasonPoints: rw.seasonPoints, bestLap: tel?.bestLap ?? 0, note: verified ? 'Result confirmed by server replay' : 'Your claimed position differed; the server result was used' })
    }
    return json(res, 404, { error: 'Not found' })
  } catch (e) { return json(res, 500, { error: (e as Error).message }) }
}

const server = http.createServer((q2, s) => { void handle(q2, s) })

// ---- WebSocket event rooms (presence, up to 25 humans, host starts with a server-issued seed) ----
interface RoomState { code: string; trackId: string; clients: Map<WebSocket, { name: string; id: string }>; host: WebSocket; started: boolean }
const rooms = new Map<string, RoomState>(); const wss = new WebSocketServer({ server, path: '/ws' })
const members = (r: RoomState) => [...r.clients.values()].map(c => c.name)
const send = (ws: WebSocket, m: unknown) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)) }
const bcast = (r: RoomState, m: unknown) => r.clients.forEach((_, ws) => send(ws, m))
wss.on('connection', ws => {
  let room: RoomState | null = null; let user: { id: number; name: string } | null = null
  ws.on('message', raw => {
    let m: { t: string; token?: string; code?: string; trackId?: string }; try { m = JSON.parse(String(raw)) } catch { return }
    if (m.t === 'auth') { const u = q<{ id: number; name: string }>('SELECT u.id,u.name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?', String(m.token ?? ''))[0]; if (!u) return send(ws, { t: 'error', error: 'Sign in first' }); user = u; return send(ws, { t: 'authed', name: u.name }) }
    if (!user) return send(ws, { t: 'error', error: 'Sign in first' })
    if (m.t === 'create') { const code = crypto.randomBytes(3).toString('hex').toUpperCase(); room = { code, trackId: String(m.trackId ?? 'city'), clients: new Map([[ws, { name: user.name, id: 'u' + user.id }]]), host: ws, started: false }; rooms.set(code, room); send(ws, { t: 'room', code, members: members(room), host: true }) }
    else if (m.t === 'join') { const r = rooms.get(String(m.code ?? '').toUpperCase()); if (!r) return send(ws, { t: 'error', error: 'No such room' }); if (r.started) return send(ws, { t: 'error', error: 'Race already started' }); if (r.clients.size >= 25) return send(ws, { t: 'error', error: 'Room is full (25)' })
      if ([...r.clients.values()].some(c => c.id === 'u' + user!.id)) return send(ws, { t: 'error', error: 'Already in this room' }); r.clients.set(ws, { name: user.name, id: 'u' + user.id }); room = r; bcast(r, { t: 'members', members: members(r) }); send(ws, { t: 'room', code: r.code, members: members(r), host: false }) }
    else if (m.t === 'start' && room && room.host === ws && !room.started) { room.started = true; bcast(room, { t: 'start', seed: crypto.randomInt(1, 2 ** 31 - 1), trackId: room.trackId, members: [...room.clients.values()] }) }
  })
  ws.on('close', () => { if (!room) return; room.clients.delete(ws); if (!room.clients.size) rooms.delete(room.code); else { if (room.host === ws) room.host = [...room.clients.keys()][0]; bcast(room, { t: 'members', members: members(room) }) } })
})

server.listen(PORT, () => console.log(`Optimum server on :${PORT} (db ${process.env.DB_PATH ?? './optimum.db'}, daily full-pay races ${ECON.dailyFullPayRaces})`))
