# Agent Customizations (`.agents/`)

This repository uses two lightweight layers of AI agent guidance:

1. **Always-on workspace rules — [AGENTS.md](../AGENTS.md)**  
   Loaded automatically at the root of the repo. Holds concise monorepo boundaries, Godot-portability invariants, doc pointers, and verification commands.
2. **On-demand workflow skills — `.agents/skills/`**  
   Loaded only when a task matches the skill's description, keeping session context clean.

## Installed Skills

- [stapler-svg](./skills/stapler-svg/SKILL.md) — Inspecting, rigging, bordering, animating, previewing, or PNG-baking character/NPC SVGs with `tools/svg/`.
- [stapler-cg](./skills/stapler-cg/SKILL.md) — Extracting chroma cutouts and compositing pixel-locked multi-beat visual-novel CG sequences with `tools/cg/`.
- [stapler-content](./skills/stapler-content/SKILL.md) — Authoring Tiled `.tmj` maps, `.dlg` visual novel scripts, locale JSONs, and `game.manifest.json` entries.
- [stapler-testing](./skills/stapler-testing/SKILL.md) — Writing deterministic Node-only Vitest unit tests for engine business logic and game portability gates.

## Guidelines for Adding Skills

- Keep the skill count small — only add a skill when a workflow has **repeatable, project-specific CLI commands, schemas, or checkpoints** (for example, a future `stapler-godot-export` skill once `tools/godot-export/` exists).
- Keep each `SKILL.md` concise (~40–70 lines) and link to [docs/architecture.md](../docs/architecture.md) or [docs/svg-asset-pipeline.md](../docs/svg-asset-pipeline.md) rather than duplicating full specs.
- Do not add generic language/library skills (TypeScript, Three.js, Git) that agents already know.
