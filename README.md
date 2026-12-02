# Sunset Coast GP

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/iqbalbeladaz/sunset-coast-gp/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/iqbalbeladaz/sunset-coast-gp/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

A complete, original top-down racing game for the make.fun bounty
**“Make the best racing game”** (`best-racing-game-20261202-2000`).

Race **3 laps of the Ember Coast Circuit** — a hand-designed coastal loop with
a long beach straight, a bridge over the bay, a hairpin, fast S-curves through
the hills and a tree-lined run home — against **5 AI rivals** (Mara, Juno,
Kito, Sable, Piper), each with its own pace, racing line and rubber-banding so
the pack stays close for the whole race.

## How to play

- **↑ / W** accelerate · **↓ / S** brake & reverse · **← → / A D** steer
- **SPACE** handbrake drift — slide the tail out, leave skid marks and smoke
- **P** pause · **R** restart · **T** reset car to the road · **M** mute
- Mouse/touch works too: drag the left half to steer, hold the right half for gas.

The countdown starts the race. Lap times, best lap, position, speed and a live
minimap are always on screen. Cross the chequered line after 3 laps for the
results table.

## What makes it a race, not a drive

- **Corners reward braking early** — the AI does the same, slowing for the
  bend it can see coming; the hairpin punishes anyone who arrives too fast.
- **Drift physics** — the handbrake trades grip for rotation, with skid
  marks, tyre smoke and a scrape of sparks when you kiss the wall.
- **A field that stays close** — rivals rubber-band gently, so a mistake costs
  places and a good corner wins them back.
- **Feel you can see** — the camera pulls back as speed rises, speed lines
  streak the frame, and the engine note (synthesised WebAudio, no files)
  climbs with the revs.
- **A track you can recognise** — beach, bay bridge, grandstand, palms and
  hills give every corner a landmark; the minimap always shows where you are.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

No build step, no network requests, no assets — every sound is synthesised
in code and every pixel is drawn on canvas.

## Files

- `game/index.html` — the page; `game/src/` — one file per job:
  `config.js` (tuning), `track.js` (the circuit spline + scenery),
  `car.js` (arcade physics + lap/checkpoint rules), `ai.js` (rival drivers),
  `world.js` (race state machine), `render.js` (world + cars),
  `hud.js` (HUD, minimap, menus), `audio.js` (synth sound),
  `input.js` (keyboard/mouse/touch), `shots.js` (screenshot scenes),
  `main.js` (boot + loop).
- `main.ts` — the entry program: copies `game/` + `screenshots/` to `/output`
  and writes `/output/dossier.json`.
- `screenshots/` — 4 real renders of the game's own code (cover first).
- `shots.json` — how each screenshot was staged (`?shot=…` + autopilot).

## Licence

MIT — see `LICENSE`.
