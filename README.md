# Stapler Engine

A lightweight 2.5D point-and-click and visual novel web engine built with TypeScript and Three.js.

Games are authored as declarative data (game.manifest.json, Tiled .tmj maps, .dlg scripts, locale JSON files, SVGs/PNGs, and .glb props) on top of @stapler/engine, keeping each game package cleanly separated and portable to native engines like Godot 4.

## Monorepo Layout

- packages/stapler-engine/ — Reusable TypeScript and Three.js engine core (@stapler/engine).
- games/paper-expressions/ — Vertical-slice test game (@stapler/paper-expressions), with game.manifest.json, public/assets/, assets-src/ source workbooks and concept art, and docs/.
- tools/svg/ — Inkscape SVG inspection, rigging, white-border, base NPC mannequin, puppet animation, and PNG baking CLI tools.
- tools/cg/ — Layered CG cutout extraction and compositing CLI tools.
- docs/ — Engine documentation (architecture.md and svg-asset-pipeline.md).
- AGENTS.md and .agents/ — Agent rules and workflow skills (see [.agents/README.md](./.agents/README.md)).
- .github/workflows/ci.yml — GitHub Actions CI pipeline (typecheck, Vitest tests, Vite build, and Playwright E2E smoke tests).
- setup.sh — Workspace setup, typecheck, test, and build script.

## Quickstart and Commands

```bash
./setup.sh                  # Install dependencies, typecheck, run tests, and build
npm run dev                 # Start Vite dev server for @stapler/paper-expressions
npm run typecheck           # Strict tsc --noEmit across engine and game workspaces
npm test                    # Run Node-only Vitest suite (engine + game portability gate)
npm run build               # Build @stapler/engine and bundle @stapler/paper-expressions
npm run test:e2e            # Run Playwright headless Chromium smoke tests
```

SVG and CG helper commands (tools/svg/ and tools/cg/):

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
npm run cg:cutout -- <input.png> --out <cutout.png>
npm run cg:compose -- <recipe.cg.json>
```

## Documentation

- Engine architecture and authoring reference: [docs/architecture.md](./docs/architecture.md)
- SVG asset and spritesheet pipeline: [docs/svg-asset-pipeline.md](./docs/svg-asset-pipeline.md)
- Paper expressions game design: [games/paper-expressions/docs/game-design.md](./games/paper-expressions/docs/game-design.md)
- Paper expressions art style guide: [games/paper-expressions/docs/art-style-guide.md](./games/paper-expressions/docs/art-style-guide.md)
- Character design — Chloe Relay: [games/paper-expressions/docs/chloe-character-design.md](./games/paper-expressions/docs/chloe-character-design.md)
- Character design — Professor Unua: [games/paper-expressions/docs/unua-character-design.md](./games/paper-expressions/docs/unua-character-design.md)
- Character design — Ada Nudos: [games/paper-expressions/docs/ada-character-design.md](./games/paper-expressions/docs/ada-character-design.md)
