/**
 * THE ONE PLACE to configure the in-game economy.
 *
 * There is exactly ONE in-game currency. It is earned by playing and spent on cars, upgrades, tracks and cosmetics.
 * It cannot be bought with real money, so nothing here is pay-to-win. It is NOT a blockchain token.
 * Rename it or change any reward amount below; the app, the tests and the server all read this file.
 */
export const CURRENCY = { name: 'Credits', icon: '🪙', short: 'CR' }

export const ECON = {
  startBalance: 5000,
  /** Prize for the podium. Shown on the results screen and used by the reward calculation. */
  podium: { 1: 600, 2: 400, 3: 250 } as Record<number, number>,
  /** Everyone who finishes earns a little: participation + places beaten. */
  participation: { base: 80, perPlaceBeaten: 6 },
  difficultyBonus: 25, // per track difficulty star
  teamWinBonus: 80,
  minRacePay: 20,
  /** Anti-farming. Races after the Nth of the day pay 25%. Podium prizes need a real field. */
  dailyFullPayRaces: 12, reducedPayMultiplier: 0.25,
  minFieldForFullPodium: 4, smallFieldPodiumMultiplier: 0.5,
  /** Reward for reaching a new level: 100 x level. */
  levelReward: (level: number) => 100 * level,
  carPrice: 3500,
  /** RLNC-inspired collectibles: small coded fragments that combine into a block, which pays out. */
  fragments: { perBlock: 6, blockReward: 250, perFinish: 1, perPodium: 1, perPerfectSignal: 1, perTeamRace: 1 },
}

/** Season (Championship) points for finishing position. Beyond the list = 0. */
export const SEASON_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
/** Personal season milestones that unlock exclusive cosmetic recognition. */
export const SEASON_MILESTONES: { points: number; item: string; label: string }[] = [
  { points: 100, item: 'paint:#c9ced6', label: 'Optimum Silver paint' },
  { points: 250, item: 'decal:laurel', label: 'Season Laurel decal' },
  { points: 500, item: 'livery:circuit', label: 'Circuit livery' },
]
/** Coded-block milestones (RLNC collectibles) that unlock exclusive items. */
export const BLOCK_MILESTONES: { blocks: number; item: string; label: string }[] = [
  { blocks: 3, item: 'decal:optimum', label: 'Optimum Mark decal' },
]
export const seasonIdOf = (d = new Date()) => `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`
export const seasonName = (id: string) => `Season ${id.replace('-', ' ')}`

/** Pure reward calculation, shared by the client and the server. */
export function raceReward(o: { pos: number; field: number; difficulty: number; teamWon?: boolean; racesToday: number }) {
  const place = Math.max(0, o.field - o.pos)
  const smallField = o.field < ECON.minFieldForFullPodium
  const prize = (ECON.podium[o.pos] ?? 0) * (smallField ? ECON.smallFieldPodiumMultiplier : 1)
  const raw = ECON.participation.base + place * ECON.participation.perPlaceBeaten + prize + o.difficulty * ECON.difficultyBonus + (o.teamWon ? ECON.teamWinBonus : 0)
  const mult = o.racesToday < ECON.dailyFullPayRaces ? 1 : ECON.reducedPayMultiplier
  const credits = Math.max(ECON.minRacePay, Math.round(raw * mult))
  const xp = Math.round((40 + place * 4 + (o.pos <= 3 ? 25 : 0)) * mult)
  const trophies = o.pos === 1 ? 3 : o.pos <= 3 ? 2 : o.pos <= Math.ceil(o.field / 2) ? 1 : 0
  const seasonPoints = smallField ? 0 : (SEASON_POINTS[o.pos - 1] ?? 0)
  return { credits, xp, trophies, seasonPoints, reduced: mult < 1, prize }
}
