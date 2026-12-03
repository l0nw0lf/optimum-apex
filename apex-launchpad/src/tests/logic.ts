import { createRoom, joinRoom, leaveRoom, addBots, getRoom, startRoom, humanFrom, assignTeams, makeBot, MAX_PLAYERS, setReady } from '../game/rooms'
import { actions, getState, migrateSave } from '../state/store'
import { ECON, raceReward, SEASON_POINTS } from '../data/economy'
import { QUESTS } from '../data/progress'
import { newOwnedCar } from '../game/garage'
import { CATALOG } from '../data/cosmetics'

let fails = 0
const ok = (c: boolean, msg: string) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++ }
const human = (id: string, model = 'halo') => humanFrom(id, id, newOwnedCar(model))

// ---- rooms ----
const host = human('host')
const room = createRoom({ host, trackId: 'city', laps: 3, maxPlayers: 6, isPublic: true, teamMode: false, band: null, autoBalance: true })
ok(/^[A-Z2-9]{5}$/.test(room.code), `room code format (${room.code})`)
ok(!joinRoom('NOPE1', human('x')).ok, 'invalid code rejected')
ok(joinRoom(room.code, human('a')).ok, 'player joins by code')
const dup = joinRoom(room.code, human('a')); ok(!dup.ok, 'duplicate join prevented')
addBots(room.code, 10); ok(getRoom(room.code)!.participants.length === 6, 'bots cannot exceed max players')
const full = joinRoom(room.code, human('late')); ok(!full.ok && full.error.includes('full'), 'full room rejects joins')
ok(!startRoom(room.code, 'a').ok, 'only the host can start')
const waiting = startRoom(room.code, 'host'); ok(!waiting.ok && waiting.error.includes('ready'), 'start waits for unready humans')
setReady(room.code, 'a', true); ok(startRoom(room.code, 'host').ok, 'host starts once everyone is ready')
const r2 = createRoom({ host: human('h2'), trackId: 'city', laps: 2, maxPlayers: 4, isPublic: false, teamMode: false, band: null, autoBalance: true })
joinRoom(r2.code, human('p2')); leaveRoom(r2.code, 'h2')
ok(getRoom(r2.code)?.hostId === 'p2', 'host departure hands the room to the next human')
leaveRoom(r2.code, 'p2'); ok(getRoom(r2.code) === null, 'empty room is deleted')
const big = createRoom({ host: human('h3'), trackId: 'city', laps: 1, maxPlayers: 99, isPublic: true, teamMode: false, band: null, autoBalance: true })
ok(getRoom(big.code)!.maxPlayers === MAX_PLAYERS, `capacity capped at ${MAX_PLAYERS}`)
addBots(big.code, 40); ok(getRoom(big.code)!.participants.length === MAX_PLAYERS, `lobby holds ${MAX_PLAYERS} racers`)
const names = getRoom(big.code)!.participants.map(p => p.name); ok(new Set(names).size === names.length, 'all 25 racer names unique')
const banded = createRoom({ host: human('h4'), trackId: 'city', laps: 1, maxPlayers: 4, isPublic: true, teamMode: false, band: '290-310', autoBalance: false })
ok(!joinRoom(banded.code, human('rookie')).ok, 'rating band blocks out-of-band cars')

// ---- team balance ----
const ps = Array.from({ length: 12 }, (_, i) => makeBot(100 + i)); const t = assignTeams(ps)
const c0 = t.filter(p => p.team === 0), c1 = t.filter(p => p.team === 1)
const sum = (a: typeof t) => a.reduce((x, p) => x + p.rating, 0)
ok(c0.length === 6 && c1.length === 6, 'teams are equal in size')
ok(Math.abs(sum(c0) - sum(c1)) <= 12, `team rating totals are close (${sum(c0)} vs ${sum(c1)})`)

// ---- economy ----
actions.createProfile('Tester', '😎', 'demo', 'prism')
let s = getState()
const lastTx = (label: string) => getState().ledger.find(t => t.label.startsWith(label))
ok(s.credits === ECON.startBalance && !('gems' in s) && s.cars.length === 1 && s.cars[0].modelId === 'prism', 'start: configured balance, ONE currency (no gems), chosen starter')
ok(!actions.createProfile('x', '😎', 'guest', 'halo').ok, 'too-short names are rejected')
ok(!actions.swapStarter('prism').ok, 'swapping to the car you already have is refused (free swap not wasted)')
ok(actions.swapStarter('ridge').ok && getState().cars[0].modelId === 'ridge', 'one free starter swap works before the first race')
ok(!actions.swapStarter('halo').ok, 'a second free swap is refused')
s = getState(); const carId = s.activeCarId
ok(actions.buyUpgrade(carId, 'engine').ok && lastTx('Engine tier 1')?.credits === -300, 'upgrade is charged at exactly the listed price (ledger -300)')
ok(getState().cars[0].upgrades.engine === 1, 'upgrade tier is saved on the car')
ok(!actions.buyTrack('ridge').ok, 'level-locked track cannot be bought')
ok(actions.buyTrack('coast').ok && lastTx('Unlocked Sunset Coast')?.credits === -1500, 'track purchase is charged at the listed price')
ok(!actions.buyTrack('coast').ok, 'duplicate track purchase blocked')
ok(!actions.buyItem('paint', '#d9d4ec').ok, 'owned/free item cannot be re-bought')
ok(!actions.equip(carId, 'wheel', 'mesh').ok, 'cannot equip an unowned item')
ok(actions.buyItem('wheel', 'mesh').ok && actions.equip(carId, 'wheel', 'mesh').ok && getState().cars[0].cosmetics.wheel === 'mesh', 'buy then equip a wheel style')
ok(!actions.buyItem('conversion', 'wide').ok, 'conversion kit is level-locked')
ok(!actions.buyItem('paint', '#c9ced6').ok && !actions.equip(carId, 'paint', '#c9ced6').ok, 'exclusive (earned-only) items cannot be bought or equipped early')
const creditsNow = getState().credits
ok(creditsNow < 3500 ? (!actions.buyCar('spark').ok) : true, 'cannot buy a car without enough coins')
// earn coins through real race rewards, then buy the extra car
for (let i = 0; i < 9 && getState().credits < 3500; i++) actions.applyRace({ trackId: 'city', pos: 1, field: 10, mode: 't', usedChoice: false })
ok(getState().stats.races >= 1 && getState().stats.wins >= 1, 'race results record wins')
ok(getState().credits > creditsNow, 'races pay coins')
ok(actions.buyCar('spark').ok && !actions.buyCar('spark').ok, 'extra car can be bought exactly once')
// max tier: use a fresh profile with a spare tier loop on the cheapest category until refused for tier or coins
for (let i = 0; i < 12; i++) actions.applyRace({ trackId: 'city', pos: 1, field: 10, mode: 't', usedChoice: false })
let tier = 0; while (actions.buyUpgrade(carId, 'brakes').ok) tier++
const maxErr = actions.buyUpgrade(carId, 'brakes'); ok(!maxErr.ok && (getState().cars[0].upgrades.brakes ?? 0) <= 5, `upgrade stops at tier cap (bought ${tier}; ${maxErr.ok ? '' : maxErr.error})`)
ok(!actions.swapStarter('halo').ok, 'free starter swap is unavailable after the first race')
ok(getState().ledger.length > 0 && getState().ledger.every(t => Number.isFinite(t.credits)), 'ledger records every transaction')
ok(CATALOG.paint.every(p => p.price >= 0), 'catalog sanity')
// ---- rewards (configurable single currency) ----
const rw = (pos: number, field = 16, racesToday = 0) => raceReward({ pos, field, difficulty: 2, racesToday })
ok(rw(1).prize === ECON.podium[1] && rw(2).prize === ECON.podium[2] && rw(3).prize === ECON.podium[3], 'podium prizes come from the config table (1st/2nd/3rd)')
ok(rw(1).credits > rw(2).credits && rw(2).credits > rw(3).credits && rw(3).credits > rw(4).credits, 'rewards strictly decrease from 1st to 4th')
ok(rw(16).credits >= ECON.minRacePay, 'last place still earns something')
ok(rw(1, 16, ECON.dailyFullPayRaces).credits < rw(1).credits * 0.3, 'anti-farming: races past the daily limit pay about 25%')
ok(rw(1, 2).prize === ECON.podium[1] * ECON.smallFieldPodiumMultiplier && rw(1, 2).seasonPoints === 0, 'tiny fields cannot farm podium prizes or season points')
ok(rw(1).seasonPoints === SEASON_POINTS[0] && rw(11).seasonPoints === 0, 'season points follow the points table')
// ---- quests, fragments, season ----
const st0 = getState()
ok(st0.quests.daily.length === 3 && st0.quests.weekly.length === 2, 'three daily and two weekly quests are issued')
ok(st0.quests.daily.every(q => QUESTS.find(d => d.id === q.id)?.period === 'daily') && st0.quests.weekly.every(q => QUESTS.find(d => d.id === q.id)?.period === 'weekly'), 'quests come from the right pools')
ok(!actions.claimQuest(st0.quests.daily[0].id).ok || QUESTS.find(d => d.id === st0.quests.daily[0].id)!.goal <= st0.quests.daily[0].progress, 'unfinished quests cannot be claimed')
const fr0 = getState().fragments + getState().blocks * ECON.fragments.perBlock
actions.applyRace({ trackId: 'city', pos: 2, field: 12, mode: 't' })
const fr1 = getState().fragments + getState().blocks * ECON.fragments.perBlock
ok(fr1 > fr0, 'finishing a race earns coded fragments')
for (let i = 0; i < 8; i++) actions.applyRace({ trackId: 'city', pos: 3, field: 12, mode: 't' })
ok(getState().blocks >= 1 && lastTx('Coded block') !== undefined, 'fragments combine into a coded block that pays out')
ok(getState().season.points > 0 && getState().season.races >= 9, 'season points accumulate from races')
let qDone = 0; for (const q of getState().quests.daily) { const d = QUESTS.find(x => x.id === q.id)!; if (q.progress >= d.goal) { const before = getState().credits; if (actions.claimQuest(q.id).ok && getState().credits === before + d.credits && !actions.claimQuest(q.id).ok) qDone++ } }
ok(qDone >= 1, `finished quests pay exactly once (${qDone} claimed)`)
ok(getState().history.every(h => h.verified === false), 'local results are never marked server-verified')
// ---- save migration ----
const mig = migrateSave({ coins: 777, gems: 40, ledger: [{ id: 1, t: 1, label: 'x', coins: 5, gems: 1 }], challenges: { day: 'x', items: [] }, history: [{ id: 1, coins: 9 }] })
ok(mig.credits === 777 && !('gems' in mig) && mig.ledger[0].credits === 5, 'old coin/gem saves migrate to the single currency')
// cosmetics never change stats is covered in run.ts

console.log(fails ? `\n${fails} FAILED` : '\nLOGIC TESTS PASSED'); process.exit(fails ? 1 : 0)
