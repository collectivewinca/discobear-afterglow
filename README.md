# Discobear: Afterglow

Discobear: Afterglow is a browser puzzle game for OpenGame Game Jam #1. Discobear, a brand-new street-art bear designed and drawn during the jam, paints with light-reactive paint that is invisible in the dark. The player places portable work lights and mirrors so beams develop each hidden mural to match a faint chalk stencil.

This repository currently contains the session-1 vertical slice: a playable Level 1 wall in Soho with a gold crown mural, one white work light, one mirror, scoring, undo, restart and results.

Status: playable vertical slice.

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
npx serve dist
```

Any plain static server works; for example:

```bash
python3 -m http.server 4173 --directory dist
```

Then open `http://localhost:4173/index.html`. The build uses relative asset paths and has no server-side code.

## Controls

- Mouse drag: move the work light or mirror
- Mouse drag a round handle: rotate the selected prop
- `R`: rotate the selected prop (`Shift+R` rotates the other way)
- `M`: select the mirror
- `C`: colour-gel stub for Level 2 (inert in this slice)
- `Space`: toggle the beam/develop hidden paint
- `Z`: undo the last action or development batch
- `Esc`: pause/menu
- `A`/`D` or arrow keys: move Discobear left and right

## How Level 1 works

The crown underpaint is pre-laid by the level data for this slice; freehand hidden-paint placement is not included. The white work light reveals the gold paint chemistry already on the wall. The mirror reflects the beam using angle of incidence equals angle of reflection. Scaffold and sign props block light. Developed paint is persistent.

The score is the percentage of chalk-stencil cells correctly developed, with a penalty for developed overspray outside the stencil. Level 1 wins at 85%. Level geometry, target zones, prop starts, blockers and the win threshold live in `src/data/levels.ts` so later levels can be data-driven.

## Engine and asset sources

Engine: TypeScript, Vite and plain Canvas 2D. Canvas 2D was chosen because the game is a small 2D positional puzzle; it keeps the dependency surface, build size and jam risk low while making beam/raster scoring straightforward.

All visible game art is greybox art drawn by code during the jam. The favicon is a newly drawn SVG created for this repository. No external images, fonts, audio, CDNs, analytics, login systems or network services are used.

Dependencies:

| Package | Version | Licence | Use |
| --- | ---: | --- | --- |
| TypeScript | 5.9.3 | Apache-2.0 | Type checking and transpilation |
| Vite | 7.3.1 | MIT | Development server and static build |
| Vitest | 4.0.15 | MIT | Unit tests |

There are no runtime npm dependencies.

## Story placeholder

The Level 1 story card is intentionally plain placeholder text (`Story text TBD`) while the game's story rewrite is in progress.

## Verification

Useful checks:

```bash
npm test
npm run typecheck
npm run build
```

The vertical slice was browser-tested offline from `dist/` with no third-party network requests.
