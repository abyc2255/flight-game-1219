# Lantern Coast Courier

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/abyc2255/flight-game-1219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/abyc2255/flight-game-1219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An entry for the [make.fun "Make the best flight game" bounty](https://make.fun/bounty/best-flight-game-20261219-1200).

**Lantern Coast Courier** is a complete, original flight game that runs
offline in a desktop browser from static files — no network request, no
build step. At dusk you take a little taildragger off a grass strip, chase
eight glowing lantern rings over a harbour town, a pine ridge and a
lighthouse, then bring her home and land on the runway before the fuel
runs dry.

The chase view keeps the aircraft in frame over recognisable terrain —
island mesh, sea, boats, houses with lit windows, a sweeping lighthouse
beam — with a lit instrument panel: compass tape with heading, altitude
and speed tapes, throttle, fuel and climb gauges, a stall warning and a
gold bearing arrow to the next ring. Pitch trades speed for height,
banking turns, and the engine and wind are synthesized live.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

- **↑ / ↓** (or W/S) pitch · **← / →** (or A/D) bank
- **Shift / Ctrl** throttle · **Space** full throttle · mouse steers too
- **R** restart the delivery

Thread each ring near its centre for more points, mind the stall, and
land slow, flat and down the middle of the strip.

## Layout

- `game/` — the playable game (`index.html` + ES modules in `game/src/`:
  `world.js` the island, `plane.js` the flight model, `render.js` the
  chase view and instruments, `audio.js` synthesized sound, `main.js`
  screens and scoring)
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to
  `/output` and writes the dossier with `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game (`?shot=title|rings|coast|landing`)

MIT licensed; see `LICENSE`.
