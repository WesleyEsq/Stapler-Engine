---
name: stapler-testing
description: >-
  Write or expand fast, deterministic Node-only Vitest unit tests for
  @stapler/engine subsystems and game content/portability gates without
  brittle DOM, WebGL, or timer dependencies.
---

# Stapler Engine — Unit Testing Skill

Use this skill when adding or reviewing unit tests across `packages/stapler-engine/` or `games/<game>/`. See [architecture.md](../../../docs/architecture.md) for subsystem contracts.

## 1. Core Testing Rules

1. **Pure Node Only (`environment: 'node'`):** Never add `jsdom`, headless browsers, real `WebGLRenderer`, or real `AudioContext`. Most Three.js scene-graph primitives (`Group`, `Mesh`, `Texture`, `DirectionalLight`, `PerspectiveCamera`) instantiate directly in Node.
2. **Deterministic Time & I/O:** Step time-dependent systems (`PaperSprite`, `FixedCamera`, `NpcController`, `MovementController`, `DialogueRunner`, `TypewriterController`) with explicit `dt` values. Never rely on `setTimeout` or `Date.now()`. Inject thin adapters (`MemoryStorageAdapter`, stubbed `fetch`, minimal event-target mocks) and clean up stubs in `afterEach` (`vi.restoreAllMocks()` / `vi.unstubAllGlobals()`).
3. **Co-located Critical-Path Files:** Place tests beside their target module as `<Module>.test.ts` (never bundled into production builds).
4. **No Game Coupling in Engine Tests:** Engine tests inside `packages/stapler-engine/` must use generic fixture names (`hero`, `room_a`, `desk`), never *Paper expressions* names or paths.

## 2. High-ROI Business Logic to Cover

- **Core Lifecycle & State:** `ModeFsm` illegal transition guards, `clampSimulationDt` bounds, `EventBus` `once`/unsubscribe/re-entrant emit safety, `GameState` flag isolation & reset, `AssetManager` `'scene'` vs `'persistent'` `.dispose()` isolation, `ManifestValidator` schema rejections, and `SceneManager` room load/unload/spawn-seeding lifecycle.
- **Navigation & World:** `TileMapBuilder` budgets, void `GID=0` omission, Tiled flip-bit masking, polyline `wallSegmentToAabbs`, `primitive` colliders, `NavGrid` X/Z wall/circle sliding, `Pathfinder` corner-cutting & blocked-goal fallback, `MovementController` WASD cancellation & `Space` cooldown, `InteractionSystem` edge-triggered `enter` zones & `oneShot`, and `NpcController` `loop`/`pingpong`/`once` patrols.
- **Narrative, Audio & Persistence:** `ScriptParser` AST & line-numbered error diagnostics, `DialogueRunner` `@if`/`!=`/unset flags/nested branches/`append`/`stop()`/`@wait`, `TypewriterController` `{p}`/`{w}` pacing, `I18nStore` fallback, `SfxConcurrencyLimiter` queue/priority/stale-drop, `resolveAudioCandidateUrls`, and `SaveManager` schema-version & slot-bounds validation.
- **Game Portability Gate (`games/<game>/src/*.test.ts`):** Pure-JSON `game.manifest.json`, zero `three`/`onSceneBuilt`/`customCssClass`, `@box` variant parity, and cross-locale key integrity.

## 3. Browser E2E Smoke Tier (Playwright, `npm run test:e2e`)

- Place per-game browser specs at `games/<game>/e2e/*.spec.ts` (never `*.test.ts`, so Vitest stays pure Node and `games/<game>/src/` stays clean).
- Keep the E2E suite small (3–5 smoke tests) covering only real browser concerns: zero console/page/HTTP errors, real SVG/CG/WebGL boot, keyboard/UI flows, live i18n, real IndexedDB save/reload, and viewport bounds.
- Assert on engine-provided hooks (`data-engine-mode`, `data-environment` on `.stapler-ui-root`, and `data-testid` on `PauseMenuView` controls). Never use arbitrary `waitForTimeout()` sleeps or fragile WebGL canvas pixel diffs.

## 4. What to Skip in Tests

Skip brittle CSS pixel-perfect snapshots, WebGL frame-by-frame image diffs, and real Web Audio hardware output assertions.

## 5. Verification

```bash
npm run typecheck
npm test            # Fast Node-only Vitest suite (~2s)
npm run build       # Production bundle check (also required before test:e2e)
npm run test:e2e    # Headless Chromium Playwright smoke suite
```
