export const xpForLevel = (lvl: number) => 100 + (lvl - 1) * 60
export interface Achievement { id: string; name: string; desc: string; icon: string; credits: number }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_race', name: 'Lights Out', desc: 'Finish your first race', icon: '🏁', credits: 200 },
  { id: 'first_win', name: 'Pole Position', desc: 'Win a race', icon: '🥇', credits: 400 },
  { id: 'podium', name: 'On the Box', desc: 'Finish on the podium', icon: '🏆', credits: 200 },
  { id: 'upgrader', name: 'Wrench Time', desc: 'Buy a performance upgrade', icon: '🔧', credits: 100 },
  { id: 'stylist', name: 'Fresh Paint', desc: 'Buy a cosmetic item', icon: '🎨', credits: 100 },
  { id: 'track_owner', name: 'Track Day', desc: 'Unlock a new track', icon: '🗺️', credits: 250 },
  { id: 'ten_races', name: 'Regular', desc: 'Finish 10 races', icon: '🔟', credits: 500 },
  { id: 'team_win', name: 'Team Player', desc: 'Win a team event', icon: '🤝', credits: 400 },
  { id: 'garage_two', name: 'Two-Car Garage', desc: 'Own two cars', icon: '🚗', credits: 300 },
  { id: 'strategist', name: 'Strategist', desc: 'Use boost, a signal or a challenge in a race', icon: '🧠', credits: 100 },
  { id: 'sharp', name: 'Sharp Reflexes', desc: 'Hit a perfect Signal reaction', icon: '⚡', credits: 200 },
  { id: 'first_block', name: 'Coded Block', desc: 'Combine fragments into your first block', icon: '🧩', credits: 200 },
]

/** What a race can add to a quest. Computed from the finished race, never typed in by the UI. */
export type Metric = 'races' | 'top5' | 'podiums' | 'wins' | 'signals' | 'encWins' | 'boosts' | 'passes' | 'pitStops' | 'fragments' | `track:${string}`
export interface QuestDef { id: string; text: string; metric: Metric; goal: number; credits: number; period: 'daily' | 'weekly' }
export const QUESTS: QuestDef[] = [
  // daily
  { id: 'd_finish', text: 'Complete a race', metric: 'races', goal: 1, credits: 150, period: 'daily' },
  { id: 'd_two', text: 'Complete 2 races', metric: 'races', goal: 2, credits: 250, period: 'daily' },
  { id: 'd_top5', text: 'Finish in the top 5', metric: 'top5', goal: 1, credits: 250, period: 'daily' },
  { id: 'd_podium', text: 'Finish on the podium', metric: 'podiums', goal: 1, credits: 300, period: 'daily' },
  { id: 'd_signal', text: 'Hit a perfect Signal reaction', metric: 'signals', goal: 1, credits: 200, period: 'daily' },
  { id: 'd_boost', text: 'Use Boost 3 times by hand', metric: 'boosts', goal: 3, credits: 200, period: 'daily' },
  { id: 'd_enc', text: 'Win a Racing Encounter', metric: 'encWins', goal: 1, credits: 200, period: 'daily' },
  { id: 'd_city', text: 'Finish a race on Neon Downtown', metric: 'track:city', goal: 1, credits: 200, period: 'daily' },
  { id: 'd_frag', text: 'Collect 3 fragments', metric: 'fragments', goal: 3, credits: 200, period: 'daily' },
  // weekly
  { id: 'w_races', text: 'Complete 10 races', metric: 'races', goal: 10, credits: 900, period: 'weekly' },
  { id: 'w_podiums', text: 'Finish on the podium 3 times', metric: 'podiums', goal: 3, credits: 1000, period: 'weekly' },
  { id: 'w_win', text: 'Win a race', metric: 'wins', goal: 1, credits: 800, period: 'weekly' },
  { id: 'w_signals', text: 'Hit 5 perfect Signal reactions', metric: 'signals', goal: 5, credits: 700, period: 'weekly' },
  { id: 'w_passes', text: 'Make 25 overtakes', metric: 'passes', goal: 25, credits: 700, period: 'weekly' },
  { id: 'w_enc', text: 'Win 8 Racing Encounters', metric: 'encWins', goal: 8, credits: 800, period: 'weekly' },
  { id: 'w_frag', text: 'Collect 20 fragments', metric: 'fragments', goal: 20, credits: 900, period: 'weekly' },
]
export const DAILY_COUNT = 3, WEEKLY_COUNT = 2
