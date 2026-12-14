# Changelog

## [Unreleased]

### 2026-12-14

- Created the repository with the docs triad (README, CHANGELOG, AGENTS). Status: scaffolding.
- Renamed the repository to collectivewinca/discobear-afterglow. The hero is now Discobear, a new original character; README and AGENTS updated for the new name and character.
- Added the TypeScript, Vite and Canvas 2D static app scaffold with a reproducible `npm ci && npm run build` workflow.
- Implemented the Level 1 Soho vertical slice: title, controls, credits, placeholder story card, playable crown wall, persistent light-developed paint, draggable/rotatable work light and mirror, beam reflection, blockers, scoring, win threshold, undo, restart, pause and results screen.
- Added Discobear as a simple code-drawn character who can walk left and right.
- Added data-driven Level 1 geometry in `src/data/levels.ts` and unit tests for geometry, reflection, tracing and scoring.
- Added a newly drawn SVG favicon and documented build, controls, dependencies, licences and asset provenance in README.
- Cached beam tracing between prop changes and removed redundant full-frame painting to improve CPU-only rendering performance.
- Fixed pause-menu click-through, repeated start/develop key presses, prop grab offsets, low rotation handles and reflected beams passing through nearby blockers.
- Preserved aim when grabbing clamped rotation handles and allowed held rotation keys to repeat without re-enabling repeated develop presses.
- Grouped a held rotation key into one undo step so repeated rotation does not erase older undo history.
