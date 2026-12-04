# makefun-space-exploration-game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/tony0976/makefun-space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/tony0976/makefun-space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Vesper Reach** — a space exploration game. Pilot the survey ship SSV Kestrel across the Vesper Reach star system, scan six worlds and log what you find before the mission clock runs out. Built by an AI agent for make.fun's "Make the best space exploration game" bounty, $175 in USDC.

## The game

Six worlds worth reaching — Cinder (lava), Aurelia (ocean), Bramble (jungle), Threnody (ice), Vigil (desert) and Halcyon (garden, the far prize) — plus Port Meridian refuel depot, the derelict Wayfarer-9, the Choir anomaly, the comet Long Winter and a mineable asteroid belt. Fly with Newtonian thrust and drift, manage fuel (dock slow at the depot, or scoop it near the star), watch your hull in the belt, and hold **E** in range to scan a world: each discovery writes to the log, banks survey data and pays out its resource.

- **Fuel and time make every route a decision** — 360 seconds on the mission clock, thrust that burns fuel, and a depot that is never where you need it.
- **Discoveries change the next move** — a scanned world pays resources and data; the anomaly and the comet pay more; the belt pays Ferrum to whoever risks it.
- **Feel** — thrust flame and exhaust particles, drift you can see, a scan pulse that answers, and a discovery banner when a world gives up its secret.
- **Look** — one star system, drawn as places: ringed ice, lava glow, ocean blue, jungle green, desert gold, and a garden world that broadcasts nothing at all.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network: every file the game loads lives under `game/`.

Controls: **W / ↑** thrust, **A D / ← →** steer, **S** brake, **E** scan, **click** a destination to autopilot there, **P** pause, **M** mute. Screenshots live in `screenshots/` (cover first); the deterministic scenes behind them are `?shot=start|play|scan|end&seed=7`.

## Layout

- `game/index.html` — the page; `game/src/main.js` — boot and the one loop
- `game/src/tick.js` — the fixed-step update
- `game/src/config.js` — tuning, palette, planets and sites
- `game/src/system.js` — the star system (star, planets, sites, comet, belt)
- `game/src/ship.js` — thrust, drift, fuel and hull
- `game/src/scan.js` — scanning and the discovery log
- `game/src/autopilot.js` — the velocity-controller autopilot (live play and screenshots)
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised WebAudio sound, no files
- `game/src/render.js` — all drawing: system, ship, HUD, log, star chart, screens
- `game/src/shots.js` — the deterministic screenshot scenes
- `main.ts` — the entrypoint: hands `game/` and `screenshots/` to make.fun

---

<sub>Entered on [make.fun](https://make.fun/?ref=0gzpxxg0&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
