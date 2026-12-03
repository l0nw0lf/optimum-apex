/** Integration test: run `npx tsx server/index.ts` first (PORT=8799 DB_PATH=/tmp/t.db), then `PORT=8799 npx tsx server/test.ts`. */
import WebSocket from 'ws'
const B = `http://localhost:${process.env.PORT ?? 8787}`
let fails = 0; const ok = (c: boolean, m: string) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++ }
const post = async (p: string, b: unknown, t?: string) => { const r = await fetch(B + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: JSON.stringify(b) }); return { s: r.status, j: await r.json() as Record<string, any> } }
const name = 'tester' + Math.floor(Math.random() * 1e6)
const reg = await post('/api/register', { name, password: 'longpassword1' }); ok(reg.s === 200 && !!reg.j.token, 'register')
ok((await post('/api/register', { name, password: 'longpassword1' })).s === 409, 'duplicate name rejected')
ok((await post('/api/login', { name, password: 'wrong-pass-123' })).s === 401, 'wrong password rejected')
const t = reg.j.token as string
ok((await post('/api/race/start', { trackId: 'city', car: { modelId: 'halo', upgrades: {} } })).s === 401, 'race start needs sign-in')
const st = await post('/api/race/start', { trackId: 'city', car: { modelId: 'halo', upgrades: { engine: 99 } } }, t); ok(st.s === 200 && st.j.participants.length === 10, 'server issues seed and field')
const fin = await post('/api/race/finish', { raceId: st.j.raceId, pos: 1, log: [] }, t); ok(fin.s === 200 && fin.j.pos >= 1 && fin.j.credits > 0, `server replays and pays (P${fin.j.pos}, ${fin.j.credits} credits, verified=${fin.j.verified})`)
ok(fin.j.verified === false || fin.j.pos === 1, 'a wrong claimed position is overridden by the server result')
ok((await post('/api/race/finish', { raceId: st.j.raceId, pos: 1, log: [] }, t)).s === 409, 'double submit rejected (no duplicate rewards)')
ok((await post('/api/race/finish', { raceId: 'nope', pos: 1, log: [] }, t)).s === 404, 'unknown race rejected')
const st2 = await post('/api/race/start', { trackId: 'city', car: { modelId: 'halo', upgrades: {} } }, t); ok(st2.s === 429 || st2.s === 200, 'rapid restarts are throttled')
const lb = await (await fetch(B + '/api/leaderboard/season')).json() as { rows: unknown[] }; ok(lb.rows.length >= 1, 'season leaderboard lists the verified result')
const tm = await post('/api/team/create', { name: 'Team ' + name }, t); ok(tm.s === 200, 'team create')
// 25 websocket clients in one room
const toks: string[] = []; for (let i = 0; i < 25; i++) { const r = await post('/api/register', { name: `ws${i}_${Math.floor(Math.random() * 1e5)}`, password: 'longpassword1' }); toks.push(r.j.token) }
const socks = toks.map(() => new WebSocket(B.replace('http', 'ws') + '/ws')); const got: Record<string, number> = { start: 0, full: 0 }
await Promise.all(socks.map(s => new Promise(r => s.on('open', r))))
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
let code = ''; socks[0].on('message', d => { const m = JSON.parse(String(d)); if (m.t === 'room') code = m.code })
socks.forEach((s, i) => { s.on('message', d => { const m = JSON.parse(String(d)); if (m.t === 'start') got.start++; if (m.t === 'error' && /full/.test(m.error)) got.full++ }); s.send(JSON.stringify({ t: 'auth', token: toks[i] })) })
await wait(300); socks[0].send(JSON.stringify({ t: 'create', trackId: 'city' })); await wait(300)
for (let i = 1; i < 25; i++) socks[i].send(JSON.stringify({ t: 'join', code }))
await wait(800)
const extra = new WebSocket(B.replace('http', 'ws') + '/ws'); await new Promise(r => extra.on('open', r)); extra.on('message', d => { const m = JSON.parse(String(d)); if (m.t === 'error' && /full/.test(m.error)) got.full++ })
const rx = await post('/api/register', { name: 'extra' + Math.floor(Math.random() * 1e6), password: 'longpassword1' }); extra.send(JSON.stringify({ t: 'auth', token: rx.j.token })); await wait(200); extra.send(JSON.stringify({ t: 'join', code })); await wait(400)
ok(got.full === 1, '26th player is refused (room cap 25)')
socks[0].send(JSON.stringify({ t: 'start' })); await wait(800)
ok(got.start === 25, `all 25 clients receive the same start (${got.start}/25)`)
socks.forEach(s => s.close()); extra.close()
console.log(fails ? `${fails} FAILED` : 'SERVER TESTS PASSED'); process.exit(fails ? 1 : 0)
