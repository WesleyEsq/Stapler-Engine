# Stapler Engine — Agent Guidelines

Monorepo for `@stapler/engine` (reusable 2.5D TypeScript + Three.js narrative/point-and-click engine) and game packages under `games/` (currently `@stapler/paper-expressions`).

## Workspace Map

- `packages/stapler-engine/` — Reusable engine runtime (`@stapler/engine`).
- `games/paper-expressions/` — Declarative vertical-slice game (`game.manifest.json`, `public/assets/`, `assets-src/`, `docs/`).
- `tools/svg/` — Inkscape SVG inspection, rigging, borders, workbooks, NPC mannequin, and PNG baking CLI.
- `docs/` — Engine reference ([architecture.md](./docs/architecture.md), [svg-asset-pipeline.md](./docs/svg-asset-pipeline.md)).

## Non-Negotiable Rules

1. **Strict Engine / Game Split:** Never put game-specific names, character IDs, routes, or story flags inside `packages/stapler-engine/`. Export all public engine APIs through `packages/stapler-engine/src/index.ts`.
2. **100% Declarative Game Packages (Godot 4 Portability):** Games define content exclusively in pure-JSON `game.manifest.json` (validated via `validateGameManifest`), Tiled `.tmj` maps, `.dlg` scripts, and `locales/*.json`. Never import `'three'`, use deprecated `onSceneBuilt`, or add custom CSS via `uiTheme.customCssClass` inside `games/<game>/`.
3. **GPU Disposal & Simulation Discipline:** Register scene Three.js objects with `AssetManager` under `'scene'` vs `'persistent'` scope, keep simulation steps clamped (`dt <= 0.05s`), and stay within `<= 2` shadow-casting lights per environment.
4. **Pure Node-Testable Logic:** Keep parsing, math, collision, pathfinding, patrols, manifest validation, and dialogue execution decoupled from DOM/WebGL/AudioContext so Vitest tests run deterministically in Node.

## Key References & Workflows

- **Engine architecture & schemas:** [docs/architecture.md](./docs/architecture.md)
- **SVG & PNG asset pipeline:** [docs/svg-asset-pipeline.md](./docs/svg-asset-pipeline.md) (use the `stapler-svg` skill for SVG edits/animations)
- **Authoring rooms, `.dlg` scripts, locales & manifests:** use the `stapler-content` skill
- **Writing or expanding engine/game unit tests:** use the `stapler-testing` skill
- ***Paper expressions* design & canonical Chloe model sheet:** [games/paper-expressions/docs/game-design.md](./games/paper-expressions/docs/game-design.md) and [games/paper-expressions/docs/chloe-character-design.md](./games/paper-expressions/docs/chloe-character-design.md) (always check before generating or reviewing Chloe CGs/portraits)

## Verification Commands

Run from the repository root before finishing changes:

```bash
npm run typecheck   # Strict tsc --noEmit across engine & game workspaces
npm test            # Node-only Vitest suite (including game portability gate)
npm run build       # Full engine + Vite production bundle check
```
