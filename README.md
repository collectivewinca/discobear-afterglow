# Discobear: Afterglow

Discobear: Afterglow is a browser action-adventure puzzle game for OpenGame Game Jam #1. Discobear, a brand-new character designed and drawn during the jam, builds the Afterglow Circuit: a chain of hidden murals painted in light-reactive paint. The player walks through each night scene, finds light-kit props, places work lights and mirrors, shapes beams with colour gels, stencil masks and shadows, and develops each mural to match a chalk stencil.

This repository currently contains three playable stations: Level 1, `Soho: The First Lantern`; Level 2, `Lower East Side: The Night Market`; and Level 3, `Bushwick: The Rooftop Circuit`.

Status: playable three-level greybox slice.

## Run locally

Requires Node.js 22+ and npm.

```bash
npm ci
npm run dev
```

Open the local URL printed by Vite.

## Build and serve the static release

```bash
npm ci
npm run build
python3 -m http.server 4173 --directory dist
```

Then open `http://localhost:4173/index.html`. The production build is a single-file HTML bundle with relative paths. It also works when `dist/index.html` is opened directly from disk in a browser, with no local server. There is no server-side code.

## Controls

- `WASD` or arrow keys: move Discobear through the scene; on the rooftop, use them at ladders to climb between fire-escape levels
- `E`: pick up props, use the generator, or enter/leave light-setup mode at a station
- Mouse drag: move a work light or mirror while in setup mode
- Mouse drag a round handle: rotate the selected prop
- `R`: rotate the selected prop (`Shift+R` rotates the other way)
- `M`: select the mirror
- `Space`: switch every placed beam on or off while in setup mode
- `1`: switch the gold beam on or off
- `2`: switch the magenta gel beam on or off
- `3`: switch the cyan gel beam on or off
- `Z`: undo the last action or development batch
- `Esc`: pause/menu

Movement keys are separate from setup keys, so walking and beam aiming do not conflict. Gel keys matter: only the selected colours fire, and each colour develops matching light-reactive paint.

## Level 1 — Soho: The First Lantern

A quiet courtyard with unlit paper lanterns holds the first station: a gold crown in invisible paint. Discobear walks in, opens the light kit, places one white work light and one mirror, and develops the crown. The mirror bounce is needed for paint blocked by courtyard props. When the stencil match reaches 85%, the lanterns light and Discobear follows the lit path to the results screen.

## Level 2 — Lower East Side: The Night Market

Two market shutters hold one picture of a night train crossing a bridge. The magenta and cyan gelled work lights develop different parts of the picture, and overlapping beams visibly mix. Props begin in different market stalls. A handcart can be pushed beneath a high shelf to reach the train stencil mask. Fixed awning shadows block direct routes, so the mirror is required for a winning score.

The stencil mask now shapes the beam itself: once collected, light passes through the train-shaped open areas instead of merely unlocking development. Both shutters are coated in hidden paint, so skipping the mask oversprays the stalls and stays below the 63% win threshold. Using the stencil with the mirror and cyan/magenta gels wins cleanly. Cyan coverage is still required in practice; magenta-only coverage remains below the threshold.

The generator is a soft timer: pull-start it with `E`, then the work lights consume the shown fuel while they are on. When fuel runs out, the lights go dark, developed paint stays in place, and the generator can be pull-started again. There is no fail state and no reset.

## Level 3 — Bushwick: The Rooftop Circuit

The path climbs a Bushwick fire escape to a rooftop water-tower wall. Discobear starts with the gold work light. Each completed relay powers a rooftop cable that unlocks the next kit piece in order: magenta after the first zone, then the cyan light and mirror after the second. The last cyan relay sits behind a tower-leg shadow, so the mirror bounce is required to win. Each completed relay also tops up the generator fuel by 18. When fuel runs out, only the lights go dark; pull-starting the generator refills it, with no fail state.

There is no dawn countdown. Powering all three relays triggers the sunrise ending and completes the circuit. Level 2 results lead directly to this station, and the night map, pause menu, restart flow and real placed-prop results count all include Level 3.

## Engine and asset sources

Engine: TypeScript, Vite and plain Canvas 2D. Canvas 2D keeps the dependency surface, build size and jam risk low while making beam tracing and raster scoring straightforward. The fixed 16:9 world remains letterboxed, while the canvas backing store matches the CSS display size multiplied by `devicePixelRatio` for sharper rendering on large and high-density screens. Developed paint is stored in a 4× mural buffer and composited with high-quality bilinear smoothing so murals stay crisp when scaled up. Pointer input is mapped through the same transform.

All visible game art is greybox art drawn by code during the jam. The favicon is a newly drawn SVG created for this repository. No external images, fonts, audio, CDNs, analytics, login systems or network services are used. ElevenLabs and fal are not credited because neither service is used in this build.

Dependencies:

| Package | Version | Licence | Use |
| --- | ---: | --- | --- |
| TypeScript | 5.9.3 | Apache-2.0 | Type checking and transpilation |
| Vite | 7.3.1 | MIT | Development server and static build |
| Vitest | 4.0.15 | MIT | Unit tests |
| vite-plugin-singlefile | 2.3.0 | MIT | Single-file offline production bundle |

There are no runtime npm dependencies.

## Verification

Useful checks:

```bash
npm test
npm run typecheck
npm run build
```

Unit tests cover polygon and reflection geometry, scoring, stencil clipping, Level 1 winnability, Level 2 stencil-required and mirror-required gelled-beam winnability, magenta-only and mirrorless failure routes, Level 3 relay-order unlocks, Level 3 mirror-required winnability, per-zone generator fuel top-ups, and the no-fail generator fuel-out behaviour. Browser verification includes direct-file loading, console-error checks, Level 3 fire-escape climbing, and letterboxed pointer/canvas checks at 2560×1440 and 3440×1440 at device pixel ratios 1 and 2.
