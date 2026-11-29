# TUMBLEWORKS: a verlet-physics sandbox — 12 build tools, breakable beams, ropes, springs, wheels, bombs, wind, 8 challenges, collapse scoring

[![best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/yansz54/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/yansz54/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A complete 2D physics sandbox that runs offline in a desktop browser from its own
static files — no library, no network request, no build step. Build with beams, planks,
ropes, springs, pins, balls, wheels, bombs, wind fans and gravity wells; then watch it
hold, sag, snap and collapse. A custom verlet engine (points + distance constraints +
rolling circles) strains every beam from green to yellow to red before it snaps, with
debris, dust, score popups and a combo multiplier.

## What is in the yard

- **12 build tools:** Beam, Plank, Ball, Wheel, Rope, Spring, Pin, Bomb, Wind Fan,
  Gravity Well, Grab, Eraser — plus 6 one-click presets: Tower, Bridge, Rover (motorised
  wheels), Catapult, Domino Run, Cannon.
- **8 challenges with live progress:** Bridge the Gap, Tower 400px, Rover 300m,
  Domino x20, Demolition 50 parts, Keep the Egg Alive, Catapult 600px, Chain Reaction x10.
  Each completion shows a banner and pays points.
- **Breakable everything:** beams tint yellow → red as strain rises and snap above their
  threshold; bombs detonate with a radial blast; gravity flips upside down; slow motion
  for watching a collapse frame by frame.
- **Dense HUD:** score, combo, parts count, FPS, time, gravity and wind indicators,
  stress legend, challenge panel, floating score texts, synthesized WebAudio thuds,
  clicks, chimes and booms (no audio files).

## Controls

| Key / mouse | Action |
| --- | --- |
| `1–0`, `Q`, `E` | Pick a build tool |
| Drag | Draw beams, planks, ropes, springs |
| Click | Drop balls, wheels, pins, bombs, fans, wells |
| `T` / `Y` / `U` / `I` / `O` / `P` | Spawn Tower, Bridge, Rover, Catapult, Domino Run, Cannon |
| `Space` | Pause |
| `G` | Flip gravity |
| `B` | Drop a bomb at the cursor |
| `S` | Slow motion |
| `R` | Reset the yard |
| `C` | Clear everything you built |
| `H` | Help overlay |

## Play it

Serve `game/` with any static server and open `game/index.html` in desktop Chrome,
for example `python3 -m http.server 8080 --directory game` and then
`http://localhost:8080/`. The four screenshots under `screenshots/` are real renders of
the game's own code in headless Chromium, staged deterministically with
`?shot=cover|collapse|build|results&seed=1` (see `METHOD.md` and `shots.json`).

## Layout

- `main.ts` — the entry program: copies `game/` + `screenshots/` to `/output` and writes
  `/output/dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.
- `game/index.html`, `game/style.css` — the page shell.
- `game/js/physics.js` — the verlet engine (points, constraints, collisions, breaking).
- `game/js/world.js` — game state, presets, the 8 challenges, scoring and combos.
- `game/js/render.js` — canvas drawing: yard, materials, stress, HUD, toolbar, banners.
- `game/js/input.js` — mouse + keyboard, drag-to-build, toolbar and preset clicks.
- `game/js/audio.js` — synthesized WebAudio sound effects.
- `game/js/shots.js` — the four staged screenshot scenes.
- `game/js/rng.js` — the seeded RNG behind every deterministic scene.
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged.

## License

MIT — see `LICENSE`.
