# AGENTS.md

Rules for agents working in this repository (Discobear: Afterglow, an entry for OpenGame Game Jam #1).

- Work on a branch and open a pull request. Never push to main.
- Merges need Alet's yes. Do not merge without it.
- No keys or secrets in the repo or in the build.
- No login, account, sign-in or email prompt for players.
- All code and assets are created new during the jam.
- Never copy code, levels or assets from earlier games or unrelated repositories.
- Discobear is a new original character, designed and drawn during the jam. Do not reuse characters, assets, story or references from earlier games anywhere in the game, art, story or docs.
- Do not run opengame deploy or publish, and do not submit the entry. Alet does those.
- Keep the docs triad (README.md, CHANGELOG.md, AGENTS.md) up to date with every change.
- Discobear has no pronouns. Refer to Discobear by name.

Implementation conventions for the current slice:

- Level geometry, target zones, prop starts, blockers and scoring thresholds belong in `src/data/levels.ts`, not in render code.
- The renderer is plain Canvas 2D; keep the static build small and dependency-light.
- Placeholder and greybox art must be drawn by code or newly created in the repository during the jam.
- Story copy remains explicit placeholder text until Alet finishes the rewrite.
