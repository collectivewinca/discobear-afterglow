# Changelog

## [Unreleased]

### 2026-12-19

- Made the Level 2 stencil mask required to win: both shutters are hidden paint, so unmasked beams overspray the stalls and stay below 63%, while stencil + mirror + cyan/magenta still wins with headroom.
- Wired Level 3 rooftop relays so developing a zone powers a visible cable and unlocks the next kit piece in order (magenta after zone one; cyan light and mirror after zone two), keeping the +18 fuel top-up per zone.
- Made the Level 3 mirror required to win by placing a tower-leg shadow under the cyan relay; the last zone fails without a bounce and wins with one.
- Smoothed developed paint with a 4× mural buffer, overlapping spray-dots and bilinear compositing so murals stay crisp on high-resolution displays.

### 2026-12-16

- Reframed Level 1 as `Soho: The First Lantern` with the Afterglow Circuit story card, courtyard lantern presentation, new win copy and updated results actions.
- Added scene exploration: Discobear walks with WASD/arrow keys, opens the Level 1 kit on approach, interacts with props and stations using `E`, and follows the lit path after a win.
- Added the playable Level 2 `Lower East Side: The Night Market` greybox with two shutter walls, magenta and cyan gelled lights, visible colour mixing, a stencil mask pickup, fixed awning shadows, a mirror, market-stall prop finding, pushable handcart and high shelf.
- Added the soft generator timer for Level 2: lights consume fuel only while on, developed paint persists when power runs out, and the generator can be pull-started again.
- Added a night map level select, pause-menu map access, title-to-Level 2 progression and real placed-prop counts on results screens.
- Added playable Level 3 `Bushwick: The Rooftop Circuit` with fire-escape climbing, three relay zones, generator fuel top-ups per completed relay, and a sunrise ending with no dawn countdown or fail state.
- Connected Level 3 through the title flow, night map, Level 2 results, pause menu, restart flow and real placed-prop results counts.
- Made the Level 2 train stencil clip beam light to its open areas once collected, rather than only gating development.
- Made Level 2 mirror-required for a winning route, lowered its win threshold to 63% for real headroom, and kept cyan coverage necessary in practice.
- Added separate gel keys: `1` toggles gold, `2` toggles magenta and `3` toggles cyan.
- Rendered the fixed 16:9 world at the displayed canvas size multiplied by `devicePixelRatio` for sharper large-screen output while preserving letterboxed pointer mapping.
- Fixed gel undo checkpoints so activating a second colour does not erase the first colour's developed paint.
- Aligned stencil clipping with the scored mural cells so shaped light does not create edge overspray.
- Fixed rooftop ladder traversal with endpoint snapping and vertical tolerance, keeping sideways movement locked during climbs.
- Fixed the production build so `dist/index.html` works when opened directly from disk as a single-file bundle and when served statically.
- Fixed the title layout so Credits no longer overlaps Discobear, letterboxed the fixed 16:9 game world with correct input mapping, and kept all five target window sizes centred.
- Extended geometry tests for colour-aware scoring, shutter-gap masks and Level 2 winnability.
- Fixed review issues so collected props survive undo, uncollected mirrors do not redirect beams, victory walkout controls stay locked, leaving the Soho kit does not immediately reopen it, and the Night Market requires some cyan coverage to win.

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
