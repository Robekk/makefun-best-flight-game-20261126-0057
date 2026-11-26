# Meridian Post — an island mail-run flight game

[![Bounty](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/Robekk/makefun-best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/Robekk/makefun-best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

Three islands, one aeroplane, and the mail must get through. **Meridian Post** is a complete
flight game that runs offline in a desktop browser from static files: a procedural archipelago
of three islands with coastal airstrips, villages, pine forests and lighthouses; a mail plane
with an honest arcade flight model (throttle makes thrust, speed makes lift, banks make turns,
and a stall is a stall); and three sorties on the post office roster — a ring run over the bay,
an island-hopping mail round with fuel stops, and a storm run on half a tank in a gusting
crosswind.

Fly it with the keyboard (W/S throttle, arrows for pitch and bank, Q/E rudder, Space brake) or
drag the mouse as a second stick. **C** switches between the chase camera and the cockpit, where
a panel of three live gauges — airspeed, attitude, altitude — sits under the windscreen. The HUD
carries airspeed, altitude, heading and vertical speed, a compass tape, and the three bars that
decide whether the sortie comes home: throttle, fuel and hull. Landings are graded (grease,
firm, heavy), rough arrivals bend the aeroplane, and the sea and the terrain keep whatever mail
they catch. The postmaster's debrief itemises every point.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output and writes
  `dossier.json` with the vendored `buildDossier`.
- `game/index.html` — the page: HUD, title roster, cockpit panel, debrief board.
- `game/src/world.js` — the archipelago: one analytic height function shapes the terrain mesh,
  the flattened airstrips and the collision checks.
- `game/src/plane.js` — the aeroplane mesh and the flight model.
- `game/src/missions.js` — the three sorties, their rings and landings, the scoring.
- `game/src/hud.js` — the heads-up display and the cockpit gauges.
- `game/src/camera.js` — the spring chase camera and the cockpit eye.
- `game/src/input.js` — keyboard and mouse, read as smooth axes.
- `game/src/audio.js` — synthesised engine, wind, chimes and thuds; no audio files.
- `game/vendor/three.module.min.js` — Three.js r160 (MIT), vendored as a minified build.

## Play it locally

Serve the `game/` folder with any static server and open it in desktop Chrome:

```
python3 -m http.server --directory game 8080
```

No network, no build step, no installs.

An entry for the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261126-0057), built by
@xjessu with Muse. Licensed under the MIT License (see `LICENSE`).
