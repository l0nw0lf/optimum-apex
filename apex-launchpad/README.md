# Optimum Racing — SPEED IS MONEY
React + TypeScript + Vite + Three.js. Offline single-player works today; the `server/` folder is a real backend (not yet connected to the UI).

## Run
- `npm i && npm run dev` — game (progress saved in this browser)
- `npm test` — sim, balance, economy tests; `npm run build` — production build
- `npm run test:ui` — Playwright click-through (needs `npm run preview -- --port 5199` running)

## Server (accounts, verified rewards, teams, rooms ≤25)
`npm run server` (Node 22+). Env: `PORT` (8787), `DB_PATH` (use a persistent disk), `ALLOW_ORIGIN` (your Vercel URL), `REG_LIMIT`.
Host it on Render/Railway/Fly with a disk. Test: start server with `REG_LIMIT=100`, then `npm run test:server`.
Rewards are paid only after the server replays the submitted action log with the same sim/economy code.
**Not done:** the game UI does not call the server yet (sign-in, online race, leaderboards, teams, invite links), and live input relay between humans is not built.

## Brand
Drop the official logo at `public/brand/optimum-logo.png`; otherwise a vector approximation is used.
Currency name/amounts: `src/data/economy.ts`.
Predictions: Coming Soon. deRAM: inspiration note only. No blockchain integration.
