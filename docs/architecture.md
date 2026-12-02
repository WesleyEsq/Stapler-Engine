# Stapler Engine — Architecture and Authoring Reference

Stapler Engine is a 2.5D point-and-click and visual novel web engine built with TypeScript and Three.js. It renders 2D paper-cutout characters standing inside compact 3D Tiled rooms while keeping every game package declarative.

## 1. Stack and Core Rules

Core stack:
- Language: TypeScript (strict mode)
- 3D renderer: Three.js (WebGLRenderer, ACESFilmicToneMapping, PCFSoftShadowMap)
- Build and test: Vite workspaces and Vitest (Node environment)
- UI layer: responsive HTML/CSS overlay driven by declarative UiThemeConfig tokens
- Audio: Web Audio API (.opus, .ogg, .mp3, .wav)
- Persistence: IndexedDB (SaveSlotData and UserSettings)
- Level authoring: Tiled Map Editor (.tmj JSON)

Non-negotiable design rules:
1. Strict engine and game split: packages/stapler-engine must contain zero references to specific games, characters, or story flags. Games import only from @stapler/engine.
2. Declarative game packages (Godot 4 portability): games define content purely in game.manifest.json (validated by validateGameManifest), Tiled .tmj maps (including primitive placeholder geometry), .dlg scripts, locale JSON files, and asset files. No raw THREE.* imports, imperative onSceneBuilt hooks, or custom CSS stylesheet overrides inside games/<game>/.
3. Deterministic GPU and audio disposal: AssetManager tracks every Three.js geometry, material, texture, and .glb hierarchy under persistent or scene scope, and calls dispose() on all scene-scoped resources during room transitions.
4. Clamped simulation step: clampSimulationDt caps frame delta at dt <= 0.05s so tab switches or frame hitches never push characters through colliders.
5. Pure logic boundaries: parsing, math, grid/AABB collisions, A* pathfinding, patrols, dialogue execution, manifest validation, and state transitions run without DOM, WebGL, or wall-clock timers so unit tests run deterministically in Node.

## 2. Monorepo and Package Layout

```text
stapler-workspace/
├── package.json                         # npm workspaces & root scripts
├── tsconfig.base.json                   # Strict TypeScript compiler defaults
├── vitest.config.ts                     # Node-only Vitest config
├── setup.sh                             # Bootstrap + typecheck + test + build
├── docs/
│   ├── architecture.md                  # This document
│   └── svg-asset-pipeline.md            # Inkscape SVG rigging/animation/baking guide
├── tools/
│   ├── cg/                              # Layered CG cutout & compositing CLI tools
│   └── svg/                             # Python SVG CLI toolkit + base_npc.svg template
├── packages/
│   └── stapler-engine/                  # @stapler/engine reusable runtime
│       └── src/
│           ├── index.ts                 # Public API exports
│           ├── types/contracts.ts       # Shared interfaces & defaults
│           ├── core/
│           │   ├── EngineApp.ts         # Main loop, subsystem wiring & dev HUD hook
│           │   ├── EventBus.ts          # Typed pub/sub signals
│           │   ├── GameState.ts         # Story flags, player state & SaveSlotData
│           │   ├── ModeFsm.ts           # BOOT/LOADING/EXPLORE/DIALOGUE/PAUSED FSM
│           │   ├── SceneManager.ts      # Async load/unload & GPU disposal lifecycle
│           │   ├── AssetManager.ts      # Scoped resource cache + .dispose()
│           │   └── ManifestValidator.ts # Pure-JSON GameManifest validator
│           ├── render/
│           │   ├── ViewportManager.ts   # ResizeObserver, DPR cap, CSS --ui-scale
│           │   ├── TileMapBuilder.ts    # .tmj parser + floor, walls & primitives
│           │   ├── PaperSprite.ts       # Cutout plane, UV anims, alphaTest shadows
│           │   ├── SvgTextureLoader.ts  # SVG/PNG rasterizer -> CanvasTexture
│           │   ├── PropLoader.ts        # .glb loader + prototype cloning
│           │   ├── LightingRig.ts       # <= 8 lights, hard cap of 2 shadow casters
│           │   ├── FixedCamera.ts       # Fixed angle, damped follow, bounds, cam light
│           │   └── DebugOverlay.ts      # Toggleable nav grid, collider & patrol lines
│           ├── navigation/
│           │   ├── NavGrid.ts           # Uint8Array grid + 2D AABB/circle colliders
│           │   ├── Pathfinder.ts        # 8-way A* + radius-aware string-pulling
│           │   ├── MovementController.ts# Click-to-move + X/Z-sliding WASD
│           │   ├── InteractionSystem.ts # Enter zones, raycast clicks & Spacebar query
│           │   └── NpcController.ts     # Idle + Tiled waypoint patrols & auto-pause
│           ├── dialogue/
│           │   ├── ScriptParser.ts      # .dlg script parser & asset extractor
│           │   ├── DialogueRunner.ts    # Dialogue AST execution state machine
│           │   ├── I18nStore.ts         # Locale JSON loader & live key lookup
│           │   └── TypewriterText.ts    # Inline {p}/{w=sec} typewriter controller
│           ├── audio/
│           │   └── AudioManager.ts      # Web Audio buses + SfxConcurrencyLimiter
│           ├── persistence/
│           │   └── SaveManager.ts       # IndexedDB save slots + user settings
│           └── ui/
│               ├── UIOverlay.ts         # Root DOM overlay + default/themed styles
│               ├── DialogueView.ts      # CG backdrop, L/C/R portraits & box variants
│               ├── PauseMenuView.ts     # Resume, Settings (Lang/Audio), Save/Load
│               ├── LoadingView.ts       # Scene transition overlay
│               └── DevHudView.ts        # Optional toggleable runtime Dev HUD
└── games/
    └── paper-expressions/               # @stapler/paper-expressions vertical slice
        ├── game.manifest.json           # Pure-JSON GameManifest (single source of truth)
        ├── index.html                   # Minimal mount container
        ├── src/
        │   ├── main.ts                  # ~20-line EngineApp mount wrapper
        │   ├── style.css                # Base viewport reset only
        │   └── milestone2_demo.test.ts  # Content integrity & Godot portability gate
        ├── assets-src/                  # Master Inkscape workbooks & concept art
        ├── docs/                        # Game design, art style guide & character sheets
        └── public/assets/               # Served maps, sprites, portraits, CGs, scripts, locales
```

## 3. Core Lifecycle and Mode State Machine

EngineApp runs a strict ModeFsm (BOOT, LOADING, EXPLORE, DIALOGUE, PAUSED) so gameplay inputs never leak into menus or loading transitions.

Input routing by mode:
- EXPLORE: pointer walks to floor tile or walks-and-interacts; WASD/Arrows slide-move smoothly; Space/Enter interacts with nearest in-range target; Esc opens the Pause Menu.
- DIALOGUE: pointer or Space/Enter completes typewriter or advances (or unhides UI); WASD/Arrows ignored; H or right-click hides or restores dialogue UI over a CG; Esc unhides UI or opens the Pause Menu.
- PAUSED: pointer clicks DOM menu; WASD/Arrows navigate; Space/Enter confirms; Esc resumes prior mode.
- LOADING: all gameplay and menu inputs are blocked.

Environment types (kind):
- explore (default): loads a .tmj room, builds geometry, colliders, NPCs, and lights, places the persistent player sprite, optionally auto-plays entryScriptId (guarded by entryScriptOnceFlag), and enters EXPLORE (or DIALOGUE during entry cutscenes).
- vn: skips 3D map loading, unloads the prior scene's VRAM, preloads referenced CGs and portraits, enters DIALOGUE directly for entryScriptId, and falls back to nextEnvironmentId if the script ends without @transition.

## 4. Rendering, Sprites, Lighting, and Camera

- Coordinate system (Godot 4 aligned): 1.0 world unit equals 1 tile. Right-handed axes: +X right, +Y up (y = 0 floor), +Z toward the camera. Tile (col, row) spans [col, col + 1] on X and [row, row + 1] on Z.
- Viewport (ViewportManager): watches the mount container with ResizeObserver, caps DPR (maxDpr, default 2), updates camera aspect, and sets CSS --ui-scale.
- Tile maps (TileMapBuilder): enforces tile budgets (maxTiles = 4096, maxDimension = 64). Emits merged floor BufferGeometry skipping void GID = 0 tiles, border walls (wallNorth, wallSouth, wallEast, wallWest, where 0 omits the wall), extruded interior_walls segments, and declarative primitive objects (box, plane, sphere).
- Paper-cutout sprites (SvgTextureLoader and PaperSprite):
  - Loads .svg or pre-baked .png (pngUrl ?? svgUrl) onto an offscreen canvas (THREE.CanvasTexture, SRGBColorSpace) cached in AssetManager.
  - Renders on PlaneGeometry with MeshStandardMaterial (alphaTest 0.5, transparent false, side DoubleSide, roughness 0.85) and a matching customDepthMaterial whose UV offset and repeat sync with sprite-sheet frames so cast shadows match the active animation silhouette.
  - Reversing horizontal facing runs a 140 ms smoothstep rotation.y paper-flip tween.
- 3D props (PropLoader): loads .glb models, caches base prototypes in AssetManager, and clones instances with per-prop shadow flags and footprint AABBs.
- Lighting (LightingRig): light budget up to maxLights = 8 with a hard cap of maxShadowLights = 2 shadow-casting lights (1024x1024 or 2048x2048 shadow maps, bias -0.0005, normalBias 0.02). Calling setDynamicLighting(false) switches to uniform ambient/flat sprite lighting.
- Camera (FixedCamera): fixed pitch and offset per environment, optional exponentially damped followPlayer, optional room bounds clamping, and an optional toggleable camera-mounted SpotLight.

## 5. Navigation, Triggers, and NPCs

- NavGrid: Uint8Array(width * height) populated from void floor tiles (GID = 0) and the collision layer, paired with sub-tile 2D AABBs (from interior_walls, .glb props, and blocking primitive objects) and circular NPC blockers (solidRadius, default 0.3).
- Pathfinder: 8-way A* (preventing diagonal corner cutting across blocked adjacent tiles) followed by radius-aware line-of-sight string-pulling (agentRadius = 0.28).
- MovementController: cancels active click-to-move paths on WASD/Arrow input, slides smoothly on separate X/Z axes against NavGrid, AABBs, and NPC circles, and selects the nearest Interactable within interactionRadius (default 1.25) on Spacebar.
- InteractionSystem: handles both enter walk-over rectangle zones (supporting oneShot) and interact raycast/proximity targets with hover cursor feedback and localized interaction prompts.
- NpcController: drives idle, walk_front, and walk_back animations and Tiled patrol polylines (loop, pingpong, once), pausing and turning toward the player during interaction, freezing outside EXPLORE, and yielding when blocked by the player.

## 6. Dialogue, Declarative UI, Audio, and Persistence

### .dlg Script Directives (ScriptParser and DialogueRunner)

Scripts store only flow, stage directions, and localization keys:
- @cg <cgId|clear> [fade|cut] — crossfades or cuts full-screen CGs from manifest.cgs.
- @bgm <trackId|stop> [fadeSec], @sfx <id>, @voice <id> — audio triggers.
- @portrait <left|center|right> <character> <pose> [left|right] or @portrait <slot> clear.
- @box <styleName> — switches dialogue box theme variant (such as default, system, thought).
- say <speaker|_> <lineKey> and append <speaker|_> <lineKey> (_ or none hides the nameplate).
- @if <flag> == <value> / @if <flag> != <value> / @else / @endif, and @set <flag> <value>.
- @transition <envId> [spawnId] [facing], @wait <seconds>, @end.
- Localized lines in locales/<lang>.json support inline {p} (click-to-continue) and {w=0.4} (timed pause) tags.

### Declarative UI and Dev HUD (UIOverlay, DialogueView, DevHudView)

- UiThemeConfig controls typography, sizing, portrait stage framing (portraitHeight, portraitOverlap, portraitInactiveBrightness, portraitDefaultFacing), CG fit/transitions, speaker tab layout (inline or floating-tab, speakerUppercase, speakerShadow), box pattern (none, dots, scanlines), cornerStaple, and named boxVariants.
- Setting enableDevHud: true on EngineAppOptions mounts DevHudView inside UIOverlay with live coordinates/FPS and toggles for Pause, Lighting, Camera Follow, Camera Light, and DebugOverlay.

### Audio and Saves (AudioManager and SaveManager)

- AudioManager routes BgmGain, SfxGain, and VoiceGain into MasterGain, probes browser codec support and resolves track candidates in opus -> ogg -> mp3 -> wav order (resolveAudioCandidateUrls), unlocks AudioContext on first user input, and caps concurrent SFX via SfxConcurrencyLimiter (default 8).
- SaveManager persists versioned SaveSlotData (default 10 manual slots plus autosave) and UserSettings in IndexedDB (stapler_db_<gameId>).

## 7. Tiled (.tmj) and GameManifest Authoring

Tiled map layers:
- floor (Tile Layer): floor tile GIDs; GID = 0 emits no mesh and marks the tile BLOCKED in NavGrid.
- collision (Tile Layer): any non-zero cell marks the tile BLOCKED.
- interior_walls (Object Layer): rectangles or polylines with height, thickness, textureId, doubleSided, castShadow, and blocksMovement. Map custom properties configure wallNorth, wallSouth, wallEast, wallWest, and fallback colors.
- objects (Object Layer): typed objects including spawn, trigger, npc, patrol, prop_glb, sprite_2d, light, and primitive (shape: box | plane | sphere, heightY, elevationY, color, emissive, blocksMovement).

Every game provides a pure-JSON game.manifest.json validated at startup and in tests by validateGameManifest. See [contracts.ts](../packages/stapler-engine/src/types/contracts.ts) and [ManifestValidator.ts](../packages/stapler-engine/src/core/ManifestValidator.ts).

## 8. Testing and Portability Gate

- Engine unit tests (npm test): pure Node Vitest tests covering AssetManager, ManifestValidator, LightingRig, FixedCamera, PaperSprite, TileMapBuilder (void tiles, walls, primitives), NavGrid, Pathfinder, InteractionSystem, NpcController, ScriptParser, DialogueRunner, I18nStore, TypewriterText, ModeFsm, SfxConcurrencyLimiter/AudioManager, and SaveManager.
- Game content and Godot portability gate (games/<game>/src/*.test.ts): validates game.manifest.json, confirms uiTheme.customCssClass is unused and every .dlg @box style exists in uiTheme.boxVariants, verifies all .tmj maps, spawns, triggers, patrols, and locale keys across languages, and asserts zero manifest.ts, three imports, or onSceneBuilt usage in game source files.
- Browser E2E smoke suite (games/<game>/e2e/*.spec.ts, npm run test:e2e): Playwright suite running headless Chromium (ANGLE/SwiftShader WebGL) against vite preview to verify real asset loading, WebGL boot, VN transitions, live localization, IndexedDB reload persistence, and viewport bounds via data-engine-mode, data-environment, and data-testid hooks.
