import { createContext, useContext } from 'react'
import type { Participant, Room } from '../game/rooms'
import type { RaceRecord } from '../state/store'

export type Screen = 'onboarding' | 'home' | 'garage' | 'races' | 'events' | 'lobby' | 'race' | 'results' | 'ranks' | 'profile' | 'rewards' | 'settings' | 'console' | 'hub'
export interface RaceSetup { code: string | null; trackId: string; laps: number; participants: Participant[]; seed: number; teamMode: boolean; autoBalance: boolean; title: string; isHost: boolean }
export interface ResultRow { id: string; name: string; family: string; carName: string; paint: string; rating: number; team?: number; isPlayer: boolean; pos: number; finishT: number; bestLap: number }
export interface RaceResult { rows: ResultRow[]; pos: number; rec: RaceRecord; fastest: { name: string; t: number }; teamScores: number[] | null; setup: RaceSetup }
export interface NavCtx { screen: Screen; go: (s: Screen) => void; lobbyCode: string | null; setLobbyCode: (c: string | null) => void; setup: RaceSetup | null; startRace: (s: RaceSetup) => void; result: RaceResult | null; setResult: (r: RaceResult) => void; trackId: string; setTrackId: (t: string) => void; quickRace: () => void }
export const Nav = createContext<NavCtx>(null as unknown as NavCtx)
export const useNav = () => useContext(Nav)
export type { Room }
