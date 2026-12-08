# Stapler Engine — Agent Guidelines

Monorepo for `@stapler/engine` (reusable 2.5D TypeScript + Three.js engine) and game packages under `games/` (`@stapler/paper-expressions` and `@stapler/fortress-meadow`).

## Workspace Map

- `packages/stapler-engine/` — Reusable engine runtime (`@stapler/engine`).
- `games/paper-expressions/` — Narrative vertical-slice game (`game.manifest.json`, `public/assets/`, `assets-src/`, `docs/`).
- `games/fortress-meadow/` — Cozy 2.5D farming & fortress-defense game (`game.manifest.json`, `public/assets/`, `asset-src/`, `docs/`, `CREDITS.md`).
- `tools/` — Asset pipeline CLIs (`tools/svg/`, `tools/cg/`, `tools/audio/`, `tools/models/`, `tools/sprites/`).
- `docs/` — Engine reference ([architecture.md](./docs/architecture.md), [svg-asset-pipeline.md](./docs/svg-asset-pipeline.md)).

## Non-Negotiable Rules

1. **Strict Engine / Game Split:** Never put game-specific names, character IDs, routes, or story flags inside `packages/stapler-engine/`. Export all public engine APIs through `packages/stapler-engine/src/index.ts`.
2. **100% Declarative Game Packages (Godot 4 Portability):** Games define content exclusively in pure-JSON `game.manifest.json` (validated via `validateGameManifest`), Tiled `.tmj` maps, `.dlg` scripts, and `locales/*.json`. Never import `'three'`, use deprecated `onSceneBuilt`, or add custom CSS via `uiTheme.customCssClass` inside `games/<game>/`.
3. **GPU Disposal & Simulation Discipline:** Register scene Three.js objects with `AssetManager` under `'scene'` vs `'persistent'` scope, keep simulation steps clamped (`dt <= 0.05s`), and stay within `<= 2` shadow-casting lights per environment.
4. **Pure Node-Testable Logic:** Keep parsing, math, collision, pathfinding, patrols, manifest validation, and dialogue execution decoupled from DOM/WebGL/AudioContext so Vitest tests run deterministically in Node.
5. **Third-Party Asset Licensing & Attribution:** Before using, converting, or promoting any third-party asset (models, sprites, textures, audio, fonts):
   - Always inspect `LICENSE*`, `README*`, and `author.txt` in `asset-src/` / `docs/credits/` first.
   - Keep raw third-party packs inside gitignored `asset-src/` (never commit or redistribute raw/paid packs standalone); promote only the minimal game-ready subset into `public/assets/`.
   - Never feed third-party assets into AI image/audio generation or training tools when their license prohibits AI training or derivatives.
   - Preserve original `author.txt` and `LICENSE*` files under `games/<game>/docs/credits/`, log the pack and license notes in `games/<game>/CREDITS.md`, and credit each author and pack **individually** (matching `author.txt`) in the game's in-game Credits screen.
   - If a pack's license is missing, paid, or unclear, note the verification requirement in `CREDITS.md` and flag it to the developer rather than assuming CC0 or unrestricted use.

## Key References & Workflows

- **Engine architecture & schemas:** [docs/architecture.md](./docs/architecture.md)
- **SVG & PNG asset pipeline:** [docs/svg-asset-pipeline.md](./docs/svg-asset-pipeline.md) (use the `stapler-svg` skill for SVG edits/animations)
- **Authoring rooms, `.dlg` scripts, locales & manifests:** use the `stapler-content` skill
- **Writing or expanding engine/game unit tests:** use the `stapler-testing` skill
- ***Paper expressions* design & canonical Chloe model sheet:** [games/paper-expressions/docs/game-design.md](./games/paper-expressions/docs/game-design.md) and [games/paper-expressions/docs/chloe-character-design.md](./games/paper-expressions/docs/chloe-character-design.md) (always check before generating or reviewing Chloe CGs/portraits)
- ***Fortress Meadow* design & asset credits:** [games/fortress-meadow/docs/game-design.md](./games/fortress-meadow/docs/game-design.md) and [games/fortress-meadow/CREDITS.md](./games/fortress-meadow/CREDITS.md)

## Verification Commands

Run from the repository root before finishing changes:

```bash
npm run typecheck   # Strict tsc --noEmit across engine & game workspaces
npm test            # Node-only Vitest suite (including game portability gate)
npm run build       # Full engine + Vite production bundle check
```
