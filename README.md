# Stapler Engine

A lightweight, decoupled **2.5D narrative point-and-click and visual-novel web engine** built with **TypeScript** and **Three.js**. Games are authored as **100% declarative data** (`game.manifest.json`, Tiled `.tmj` maps, `.dlg` scripts, locale JSONs, SVGs/PNGs, and `.glb` props) on top of `@stapler/engine`, keeping game packages clean and portable to native engines such as Godot 4.

## Monorepo Layout

- `packages/stapler-engine/` — Reusable TypeScript + Three.js engine core (`@stapler/engine`).
- `games/paper-expressions/` — Vertical-slice test game (`@stapler/paper-expressions`), including its `game.manifest.json`, `public/assets/`, `assets-src/` source workbooks/concept art, and `docs/`.
- `tools/svg/` — Inkscape SVG inspection, rigging, sticker-border, base-NPC mannequin, puppet animation, and PNG baking CLI toolkit.
- `docs/` — Living engine documentation (`architecture.md` and `svg-asset-pipeline.md`).
- `AGENTS.md` & `.agents/` — Always-on agent guardrails and on-demand workflow skills (`stapler-svg`, `stapler-content`, `stapler-testing`; see [.agents/README.md](./.agents/README.md)).
- `.github/workflows/ci.yml` — GitHub Actions CI pipeline (typecheck, Vitest unit/portability tests, Vite build, and Playwright E2E smoke suite).
- `setup.sh` — Workspace bootstrap, typecheck, test, and build verification script.

## Quickstart & Commands

```bash
./setup.sh                  # Install dependencies, typecheck, run tests, and build
npm run dev                 # Start Vite dev server for @stapler/paper-expressions
npm run typecheck           # Strict tsc --noEmit across engine and game workspaces
npm test                    # Run Node-only Vitest suite (engine + game portability gate)
npm run build               # Build @stapler/engine and bundle @stapler/paper-expressions
npm run test:e2e            # Run Playwright headless Chromium smoke tests against the built game
```

SVG & portable asset pipeline helpers (`tools/svg/`):

```bash
npm run svg:inspect -- <file.svg>
npm run svg:rig -- <file.svg> --map <rig.json> --out <rigged.svg>
npm run svg:border -- <file.svg>
npm run svg:workbook -- <rigged.svg> --out <workbook.svg>
npm run svg:compile-sheet -- <sheet_recipe.json>
npm run svg:npc -- <out.svg>
npm run svg:pose -- <npc.svg> --preset walk
npm run svg:preview -- <file.svg>
npm run svg:bake-png -- games/paper-expressions --dry-run
```

## Documentation

- **Engine Architecture & Authoring Reference:** [docs/architecture.md](./docs/architecture.md)
- **SVG Asset & Spritesheet Pipeline:** [docs/svg-asset-pipeline.md](./docs/svg-asset-pipeline.md)
- **Test Game (*Paper expressions*) Design:** [games/paper-expressions/docs/game-design.md](./games/paper-expressions/docs/game-design.md)
- **Protagonist Design Sheet (Chloe Relay):** [games/paper-expressions/docs/chloe-character-design.md](./games/paper-expressions/docs/chloe-character-design.md)
- **Supporting Character Sheet (Professor Unua):** [games/paper-expressions/docs/unua-character-design.md](./games/paper-expressions/docs/unua-character-design.md)
