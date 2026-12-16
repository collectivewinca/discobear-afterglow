# Discobear: Afterglow

Discobear: Afterglow is a browser action-adventure puzzle game for OpenGame Game Jam #1. Discobear, a brand-new character designed and drawn during the jam, builds the Afterglow Circuit: a chain of hidden murals painted in light-reactive paint. The player walks through each night scene, finds light-kit props, places work lights and mirrors, shapes beams with colour gels, stencil masks and shadows, and develops each mural to match a chalk stencil.

This repository currently contains two playable stations: Level 1, `Soho: The First Lantern`, and Level 2, `Lower East Side: The Night Market`. Level 3 has data groundwork only and is not playable yet.

Status: playable two-level greybox slice.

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

- `WASD` or arrow keys: move Discobear through the scene
- `E`: pick up props, use the generator, or enter/leave light-setup mode at a station
- Mouse drag: move a work light or mirror while in setup mode
- Mouse drag a round handle: rotate the selected prop
- `R`: rotate the selected prop (`Shift+R` rotates the other way)
- `M`: select the mirror
- `Space`: switch the beam on or off while in setup mode
- `Z`: undo the last action or development batch
- `Esc`: pause/menu

Movement keys are separate from setup keys, so walking and beam aiming do not conflict.

## Level 1 — Soho: The First Lantern

A quiet courtyard with unlit paper lanterns holds the first station: a gold crown in invisible paint. Discobear walks in, opens the light kit, places one white work light and one mirror, and develops the crown. The mirror bounce is needed for paint blocked by courtyard props. When the stencil match reaches 85%, the lanterns light and Discobear follows the lit path to the results screen.

## Level 2 — Lower East Side: The Night Market

Two market shutters hold one picture of a night train crossing a bridge. The magenta and cyan gelled work lights develop different parts of the picture, and overlapping beams visibly mix. Props begin in different market stalls. A handcart can be pushed beneath a high shelf to reach the train stencil mask. A fixed awning shadow blocks parts of the wall, and the mirror can carry light around awkward angles.

The generator is a soft timer: pull-start it with `E`, then the work lights consume the shown fuel while they are on. When fuel runs out, the lights go dark, developed paint stays in place, and the generator can be pull-started again. There is no fail state and no reset. Both shutters win at 60% stencil match.

## Engine and asset sources

Engine: TypeScript, Vite and plain Canvas 2D. Canvas 2D keeps the dependency surface, build size and jam risk low while making beam tracing and raster scoring straightforward.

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

Unit tests cover polygon and reflection geometry, scoring, Level 1 winnability, and Level 2 gelled-beam winnability. Browser verification includes static-server and direct-file loading, console-error checks, resize checks, the Level 1 walk-in/setup/walk-out flow, and the Level 2 exploration/generator flow.
