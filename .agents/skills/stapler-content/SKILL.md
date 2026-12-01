---
name: stapler-content
description: >-
  Author or edit Stapler Engine game content — Tiled .tmj maps, .dlg dialogue
  scripts, locale JSON files, and game.manifest.json entries — while keeping
  games 100% declarative and passing the content integrity and Godot portability gate.
---

# Stapler Engine — Game Content Authoring Skill

Use this workflow whenever adding or editing environments, props, NPCs, dialogues, themes, or locales inside `games/<game>/`. See [architecture.md](../../../docs/architecture.md) for full engine internals.

## 1. Declarative Portability Rules

1. Keep `games/<game>/game.manifest.json` pure JSON (validated by `validateGameManifest`). Never create a `manifest.ts`.
2. Never import `'three'`, use deprecated `onSceneBuilt`, or add custom game CSS (`uiTheme.customCssClass`) in `games/<game>/src/`.
3. Express dialogue styling through `uiTheme` and `uiTheme.boxVariants` tokens (`background`, `textColor`, `borderColor`, `borderWidth`, `borderStyle`, `radius`, `boxShadow`, `fontFamily`, `fontStyle`, `pattern`, `cornerStaple`, `speaker*`, `hintColor`).

## 2. Authoring Tiled Rooms (`.tmj`)

- **Units & Axes:** `1.0` tile = `32px` (`px = tile * 32`). `+X` right, `+Y` up, `+Z` toward camera. Set `wallSouth = 0` so the fixed camera is never occluded.
- **Budgets:** Keep maps within `<= 4096` tiles, `<= 64` per side, `<= 8` lights total, and **`<= 2` shadow-casting lights** across manifest + map lights combined.
- **Standard Layers:**
  - `floor` (tile layer): `GID = 0` emits no floor quad and auto-blocks `NavGrid` (use for L-shaped rooms/alcoves).
  - `collision` (tile layer): non-zero cells mark blocked tiles.
  - `interior_walls` (object layer): rectangles/polylines with `height`, `thickness`, `textureId`, `doubleSided`, `castShadow`, `blocksMovement`.
  - `objects` (object layer): typed objects:
    - `spawn`: `facing` (`front|back|left|right`). Place return spawns outside `enter` trigger zones.
    - `trigger`: `triggerMode` (`enter|interact`), `scriptId`, `targetEnv`, `targetSpawnId`, `facing`, `label`, `interactionRadius`, `oneShot`.
    - `npc`: `spriteId`, `scriptId`, `label`, `interactionRadius`, `solidRadius`, `patrolPath`, `patrolMode` (`loop|pingpong|once`), `moveSpeed`, `waitAtWaypointSec`.
    - `patrol`: polyline/polygon whose `name` matches an NPC's `patrolPath`.
    - `prop_glb`: `modelUrl`, `scale`, `rotationY`, `castShadow`, `receiveShadow`, `collider` (`"none"` or rectangle bounds).
    - `sprite_2d`: `spriteId`, optional `worldHeight`.
    - `primitive`: declarative greybox shapes — `shape` (`box|plane|sphere`), `heightY`, `elevationY` (bottom Y above floor), `rotationY`, `color`, `roughness`, `emissive`, `emissiveIntensity`, `castShadow`, `receiveShadow`, `blocksMovement`.
    - `light`: `lightType` (`directional|point|spot|hemisphere`), `color`, `groundColor`, `intensity`, `heightY`, `distance`, `decay`, `castShadow`.

## 3. Authoring `.dlg` Scripts & Locales

- **Directives:** `@cg <cgId|clear> [fade|cut]`, `@bgm <trackId|stop> [fadeSec]`, `@portrait <left|center|right> <char> <pose> [left|right]` / `@portrait <slot> clear`, `@box <styleName>`, `@sfx <id>`, `@voice <id>`, `say <speaker|_> <lineKey>`, `append <speaker|_> <lineKey>`, `@if <flag> ==|!= <value>` / `@else` / `@endif`, `@set <flag> <value>`, `@transition <envId> [spawnId] [facing]`, `@wait <seconds>`, `@end`.
- **Narration & Pacing:** Use `_` or `none` as speaker for nameless narration. Use `{p}` (click pause) and `{w=0.35}` (timed beat) inside locale text strings, never inside `.dlg`.
- **Parity Rules:**
  - Every non-`default` `@box <style>` must be defined in `game.manifest.json` under `uiTheme.boxVariants`.
  - Every new speaker (`speakers`), dialogue line (`lines`), room title (`environments`), and trigger/NPC `label` (`ui`) must be added to **every** locale in `supportedLocales` (e.g., `locales/en.json` and `locales/es.json`).

## 4. Manifest Wiring & Verification

1. Register new rooms (`kind: "explore"` with `mapUrl`/`camera`, or `kind: "vn"` with `entryScriptId`/`nextEnvironmentId`), `scripts`, `sprites` (`svgUrl`/`pngUrl`), `portraits`, `cgs`, and `audio` (`opus`/`ogg`/`mp3`/`wav`) in `game.manifest.json`.
2. Add any newly created `.tmj` or `.dlg` files to the game's integrity test (e.g., `games/paper-expressions/src/milestone2_demo.test.ts`) so they are validated automatically.
3. Run verification from the repo root:
   - `npm run typecheck`
   - `npm test` (checks `validateGameManifest`, map budgets, transitions, patrols, locale keys, `@box` variants, and the Godot portability gate)
   - `npm run build`
