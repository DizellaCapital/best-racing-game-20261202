# Volcano Rush

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/DizellaCapital/best-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/DizellaCapital/best-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original top-down racing game built for the [make.fun "Make the best racing game" bounty](https://make.fun/bounty/best-racing-game-20261202-2000). Three laps around a live volcano — brake early for the hairpins, drift the S-curves, and beat EMBER, SLAG and CINDER to the checker flag. The lava is not a shortcut.

## Play

Serve `game/` with any static server (or run `node serve.ts`) and open it in a desktop browser:

- **↑ / W** accelerate — **↓ / S** brake / reverse — **← → / A D** steer — **SPACE** drift
- **ENTER** or click to start, **R** to race again after the finish.
- The game runs entirely from its own files: no network request, no assets, all art drawn in code and all sound synthesized live with WebAudio.

## What is in the screenshots

A recognizable crater-ring track, four cars with distinct silhouettes, a lap counter, a big speed readout, race-progress dots, and a checker finish line that decides the race. The cover shows lap 2 of 3 on the main straight with the field bunched at the finish line.

## Layout

- `game/index.html` — the page; `game/src/` — one file per job: `config.js` (tuning), `track.js` (loop geometry + checkpoints), `car.js` (physics + drift), `ai.js` (rival drivers + rubber-band), `render.js` (all art + HUD), `input.js`, `audio.js`, `shots.js` (staged screenshot states), `main.js` (race state machine).
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` and writes `dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `screenshots/` — four real renders of the game's own code.

## License

MIT — see [LICENSE](LICENSE).
