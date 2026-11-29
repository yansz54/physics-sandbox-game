# METHOD — TUMBLEWORKS: Gravity Yard

## What the game is

TUMBLEWORKS is a 2D verlet-physics sandbox in a desktop browser, built from scratch
with no engine and no library. The player builds structures from beams, planks, ropes,
springs, pins, balls, wheels, bombs, wind fans and gravity wells, spawns one-click
presets (Tower, Bridge, motorised Rover, Catapult, Domino Run, Cannon), and chases 8
challenges with live progress bars. Beams strain from green to yellow to red and snap
above their threshold; breaks pay points with a combo multiplier, bombs blast
structures apart, and gravity can be flipped upside down.

## Physics notes

- Verlet integration, fixed step 1/60 s, 8 constraint-relaxation passes per step.
- Points (with optional circle radius), distance constraints (beam / plank / rope /
  spring), static AABB platforms, circle-vs-circle collision.
- Break thresholds: wood beams snap at 24% strain, steel at 42%; ropes only resist
  stretching; springs correct softly (k = 0.12).
- Gravity 1400 px/s², yard scale 3 px = 1 m (the 300 m rover challenge is a 900 px
  drive from the rover's home at x = 260; distance ticks every 50 m are painted on the
  ground). Deterministic for a fixed seed: all randomness flows from `game/js/rng.js`
  (mulberry32); the staged scenes step the real simulation a fixed number of steps.

## Controls

Keys `1–0`, `Q`, `E` pick tools; drag draws beams/planks/ropes/springs; click drops
balls, wheels, pins, bombs, fans, wells; `T/Y/U/I/O/P` spawn presets; `Space` pause;
`G` flip gravity; `B` bomb at cursor; `S` slow motion; `R` reset; `C` clear; `H` help.
Full list is in the in-game help overlay and in `README.md`.

## How the screenshots were staged

Served locally with `python3 -m http.server 8080 --directory game`, then rendered in
headless Chromium at 1280x800 with `--virtual-time-budget=8000`:

```
~/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome --headless=new \
  --disable-gpu --no-sandbox --screenshot=<out>.png --window-size=1280,800 \
  --virtual-time-budget=8000 --hide-scrollbars \
  "http://localhost:8080/?shot=<name>&seed=1"
```

Each `?shot=` scene (`game/js/shots.js`) builds a fixed world from the same presets and
tools the player uses, steps the real simulation forward a fixed number of steps from
seed 1, and freezes it — so every frame is the game's own code mid-play. PNGs were
converted to JPEG quality 85 (1280x800, each ≤ 256 KiB) with no other editing.

- `1-cover.jpg` — `?shot=cover`: bridge collapsing under dropped balls, rover
  mid-flight off the high ledge, tower standing, dominoes toppling, catapult firing,
  fan blowing, bomb ticking, toolbar + goals panel + score popups.
- `2-collapse.jpg` — `?shot=collapse`: two towers mid-collapse after bombs at their
  bases, stress-red beams snapping, debris.
- `3-build.jpg` — `?shot=build`: half-built bridge and rover with the beam tool's ghost
  preview over the gap.
- `4-results.jpg` — `?shot=results`: yard report panel, challenge-complete banner,
  5 of 8 challenges done, construction standing.

## Verification

- Playtested in headless Chromium via the staged scenes; every screenshot was viewed
  and every label, number and glyph checked by eye; overlaps fixed before handover.
- Input smoke-tested by driving the live game (tool picks, drag-to-build, preset
  spawns, pause, gravity flip) — no console errors.
- `main.ts` run twice with `MAKEFUN_OUTPUT_DIR=out node main.ts`; both runs succeed
  and produce byte-identical `dossier.json` (see the dossier sha256 in the build log).
- No file under `game/` references `http`/`https` or anything outside `game/`; the
  game makes zero network requests. Sound is synthesized WebAudio; fonts are system
  fonts only.
- Seeds: every staged scene uses `seed=1` (URL parameter), so re-running the commands
  above reproduces the same four frames.
