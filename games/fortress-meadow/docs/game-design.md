# Fortress Meadow — Game Design Document

Related docs:
- [CREDITS.md](../CREDITS.md) — Asset attributions & licenses (preserved raw `.txt` files in [docs/credits/](./credits/))
- [architecture.md](../../../docs/architecture.md) — `@stapler/engine` architecture & declarative rules

---

## 1. Identity, Premise & Core Fantasy

- **Title:** Fortress Meadow
- **Genre:** Cozy 2.5D Farming & Light Fortress Defense
- **Tone:** Warm, calm, and simple at the end of the day — **not** a stressful roguelite or economic survival pressure-cooker.
- **One-Line Pitch:** Tend a peaceful farm built atop sacred land of the Undead Nation, raise a cozy fortress around your crops, hire townsfolk and soldiers, and step out sword in hand when skeleton waves come to reclaim the meadow.

### Premise & The Hook
You are a warrior entrusted with maintaining a quiet homestead in a sunlit clearing. There is just one catch: **your farmland sits directly on top of ground sacred to the Undead Nation.**

Rather than racing against bank foreclosures or punishing deadlines, the game revolves around a relaxed, tactile contrast:
1. **Peaceful Homesteading:** Grow crops at an unhurried pace across a wide, open meadow.
2. **Spatial Fortification:** Turn that open field into your own little fortress by placing walls, gates, and defenses around your crops.
3. **Sword in Hand & Hired Help:** Recruit helpers and soldiers to share the work and guard the perimeter, while personally fighting off skeleton waves with your sword whenever the Undead Nation comes knocking.

### Design Pillars (What the Game Is — and Is Not)
- **Cozy & Low-Stress:** **No monthly bank quotas, no auction deadlines, and no hard Game Over.** If skeletons break through a fence, they may damage a section of wall or trample a few crops — you simply repair and replant on the next calm morning.
- **Keep It Simple:** Maintain your plants, strengthen your perimeter, recruit help, and defend your home. Avoid bloated management spreadsheets or punishing stamina traps.
- **Player-Shaped Meadow:** Give the player a generous, uncluttered grassy canvas so the fortress layout feels genuinely theirs.
- **Engine-First Growth:** Every new gameplay system (larger environments, direct controls, pixel-art hierarchical menus, real-time sword combat, grid building, hired allies) is built incrementally as reusable, declarative capabilities inside `@stapler/engine`.

---

## 2. World Layout, Scale & Visual Direction

Visuals combine curated low-poly 3D props and buildings with crisp nearest-neighbor 2D pixel-art `PaperSprite` characters (raw packs live in gitignored `asset-src/`, and converted third-party outputs under `public/assets/{audio,models,sprites}` are also gitignored locally rather than redistributed in git; only original assets like `onion_stages.png` and `meadow_tiles.png` are tracked):

### The Meadow (Primary Environment)
- **Wide, Uncluttered Field:** The playable farm must be substantially larger than the initial `22×18` prototype (targeting `40×36` to `56×56`+ as engine environment scale expands). Most of the central meadow should remain **open, clear grass** so the player has real room to expand crop plots and erect fortress walls around them, with only essential homestead landmarks (barn/cabin, sell box/well) tucked neatly aside.
- **Dense Forest Borders:** The outer perimeter of the map is framed by **thick, multi-layered rows of trees and foliage** paired with tight `camera.bounds` so the edges of the ground plane are never visible against the sky backdrop.
- **The Eastern Road (Future Town Connection):** A clear dirt path leads out of the meadow through the eastern treeline. Once urban 3D model packs are available, walking to the end of this road will transition to a small nearby **Town** scene.

### The Future Small Town (Planned Environment)
- Connected seamlessly via a walk-over transition at the end of the meadow's eastern road (`pausesClock: true` so players can browse calmly).
- Home to two core destinations:
  - **Merchant:** Sell harvested produce and purchase seeds, materials, and supplies.
  - **Guild:** Recruit soldiers and farmhands (`Archer`, `Knight`, `Priest`, `Lancer`, `Wizard`, etc. — sprites already present in `asset-src/`) who live and work on your homestead.

### Flat Terrain & Long-Term Outlook
- Currently the entire playable ground sits on a flat `y = 0` plane. For core gameplay, flatness is actually an asset: grid farming, wall placement, 2D `NavGrid` / A* pathfinding, and 2.5D melee hitboxes stay crisp and predictable.
- To avoid an overly "flat board" look over time:
  - *Near term:* Use varied ground tiles, scattered foliage, and elevated decorative rock/cliff silhouettes behind the dense forest border.
  - *Long term (engine evolution):* If sloped walkable terrain becomes desirable later, `@stapler/engine` can add an optional per-tile `heightMap` visual offset while keeping navigation and combat math cleanly 2D in `(x, z)`.

### Characters & Audio
- **Protagonist:** Pixel-art **Swordsman** (`idle`, `walk`, `attack_01`–`03`, `hurt`, `death`).
- **Undead Nation Raiders:** Four escalating skeleton tiers already prepared in [sprites.recipe.json](../sprites.recipe.json): `Skeleton`, `Skeleton Archer`, `Armored Skeleton`, and `Greatsword Skeleton` (plus `arrow_01` projectiles).
- **Audio Direction:** Daytime meadow BGM (`bgm_farm` / `regrowth wip`), Pause Menu BGM (`bgm_pause` / `journey`), and Raid BGM (`bgm_raid` / `boss battle`), with extra tracks (`town`, `shop`, `blossom`, `start`) ready in `asset-src/` for the future town and UI polish. All shipped as compressed `.opus`.

---

## 3. Controls, HUD & Pixel-Art UI Direction

Because Fortress Meadow blends farming, building, and real-time sword defense, its interaction flow differs significantly from a traditional point-and-click visual novel:

- **Direct Action Controls (Moving Beyond Point-and-Click):**
  - Mixing "left-click to walk" with "left-click to farm/build/attack" interrupts the flow of an action-farming game.
  - Target control scheme (configurable declaratively in `@stapler/engine`): **WASD / Arrow keys** for direct movement, while **click / Space / action key** immediately uses the selected tool, swings the sword, or places a selected defense in front of the player or on the targeted tile.
- **Top Icon Tool Bar & Proper Inventory:**
  - Place clear **pixel-art tool/action icons along the top HUD** (e.g., Hoe/Smart Farm, Watering Can, Seeds, Sword, Build Defense, Inventory) so the player's available actions are immediately legible and the bottom of the viewport stays open to showcase the meadow.
  - Introduce a clean, straightforward **Inventory** for seeds, harvested crops, building materials, and placeable fortifications rather than hiding items inside ad-hoc modal counters.
- **Unhurried Visual Clock:**
  - Replace the short numeric countdown (`120s`) with a **much longer day cycle** displayed as a **visual clock / sun-and-moon dial**. Players should have ample calm time to tend crops and tweak their defenses before dusk arrives.
- **Classic Two-Level Pixel-Art Pause Menu:**
  - Rather than the wide visual-novel-style tabbed pause screen, Fortress Meadow aims for a **classic hierarchical pause menu**:
    - *Level 1 (compact main menu):* **Resume**, **Save / Load**, **Settings**, **Exit**.
    - *Level 2:* Selecting an option opens its focused submenu with a clean Back button.
  - Styled declaratively in **pixel art** (crisp pixel borders/9-slice frames and pixel typography) by expanding `@stapler/engine`'s `UiThemeConfig` customization options.

---

## 4. Core Gameplay Loop

1. **Calm Daytime (Farm & Fortify):**
   - Tend your crops (till, plant, water, harvest) across the open meadow.
   - Ship or sell produce for gold, manage your inventory, and expand your fortress walls, gates, and defensive structures around your plots.
   - *(Future)* Walk down the eastern road to visit the Town's Merchant and Guild while the day clock pauses.
2. **Dusk & Undead Wave (Defend):**
   - As the visual clock reaches dusk, the lighting shifts warmly into twilight (`bgm_raid` cues in) and a wave of skeletons emerges from the forest border toward your crops and perimeter.
   - Fight **sword in hand** (melee swings should remain responsive and **not** be blocked by empty farming stamina) while your walls funnel raiders and hired guards/defenses assist.
3. **Calm Night Settlement & Next Morning:**
   - Once the wave is cleared (or you rest at the barn), watered surviving crops advance their growth, shipped produce pays out, stamina refills, and a peaceful new morning begins — with no foreclosure check or run-ending penalty.

---

## 5. Current State vs. Target Scope

### What Exists Today (Milestone 1 — Minimal Onion MVP)
The current playable build proves the basic engine integration but is intentionally minimal and still reflects an earlier design draft:
- Single small `22×18` map ([farm_meadow.tmj](../public/assets/maps/farm_meadow.tmj)) with 24 farmable onion plots, cluttered center props, and sparse edge trees.
- Basic farming loop (`Smart`, `Hoe`, `Seed`, `Water`, `Harvest`), Market modal, Sell Box, and end-of-day settlement.
- Legacy 120s numeric timer, monthly bank quota / auction Game Over logic, point-and-click floor movement mixed with farming clicks, and the visual-novel-style tabbed pause menu.
- No sword combat, no active skeleton waves, no placeable defenses, no full inventory view, and no hired NPCs yet.

### Target Reusable Capabilities for `@stapler/engine`
Expanding Fortress Meadow steadily — **a few small, self-contained changes at a time** — will drive the following reusable engine upgrades in `packages/stapler-engine/`:

| Engine Area | Capability Needed |
|---|---|
| **World & Rendering** | Larger map budgets/performance (e.g., dense border foliage), daylight-to-dusk lighting transitions, and optional future elevation/height support. |
| **Input & Control Modes** | Declarative control scheme (`point_and_click` vs. `direct_action`) so action/farming games never fight point-and-click walking. |
| **UI & Menu Customization** | Declarative pixel-art theme tokens, top icon toolbar + real Inventory UI, visual day clock widget, and a classic 2-level hierarchical Pause Menu mode. |
| **Simulation Rules** | Optional (disabled by default for cozy play) quotas, longer configurable day clocks, and phase triggers (Day → Dusk Raid → Settlement). |
| **Combat & Projectiles** | Pure Node-testable 2D XZ melee arcs, knockback, hit/hurt/death animation triggers on `PaperSprite`, and simple projectiles (`arrow_01`). |
| **Grid Building & Live Nav** | Declarative placeable structures (walls, gates, turrets) with HP/repair that update `NavGrid` at runtime. |
| **Autonomous Agents** | Declarative AI roles for undead wave raiders and hired allies (daytime farm help / nighttime perimeter defense). |

---

## 6. Incremental Roadmap (Small Steps, Low Complexity)

Each milestone should leave the game clean, playable, and covered by Node tests before moving to the next:

### Milestone 1 — Minimal Onion Prototype *(Complete — Legacy Baseline)*
- Proved 3D `.glb` + pixel-art `PaperSprite` diorama rendering, 24 farmable onion tiles, Market/Sell Box, and declarative manifest validation.

### Milestone 2 — Open Meadow, Cozy Rules & Core UX Overhaul *(Next)*
- **Drop mandatory bank quotas / auction Game Over** from Fortress Meadow's rules and extend day length into an unhurried cycle.
- **Rebuild `farm_meadow.tmj`:** Significantly larger map, wide uncluttered central grass field, dense multi-row forest borders hiding all plane edges, clean `camera.bounds`, and the eastern road stub ready for the future town.
- **Direct action controls:** Separate WASD movement from tool/action execution.
- **UI & Pause upgrade:** Top pixel-art icon bar for tools/actions, visual day clock, basic Inventory panel, and classic 2-level pixel-art Pause Menu (*Resume / Save / Settings / Exit*).

### Milestone 3 — Sword in Hand & First Undead Waves
- Add the **Sword** to the top icon bar using `swordsman.png`'s `attack_01`–`03` animations with crisp XZ hitboxes and knockback.
- Trigger dusk skeleton waves emerging from the forest edge (starting with `Skeleton`, later adding `Skeleton Archer`, `Armored Skeleton`, and `Greatsword Skeleton`).
- Cozy damage model: raiders that slip past damage/trample crops rather than ending the game.

### Milestone 4 — Building the Fortress
- Placeable wooden fences/walls, gates, and starter arrow defenses (`garden_fence.glb`, `garden_gate.glb`, `arrow_01`) directly on the open meadow grid.
- Live `NavGrid` updates so walls genuinely funnel and block skeletons, plus simple daytime repair/repositioning.

### Milestone 5 — Hired Help & The Town Down the Road
- Connect the **Town** environment at the end of the eastern road once urban 3D assets are ready (`pausesClock: true`, `town` / `shop` BGM).
- Add the **Merchant** (selling produce, buying seeds/materials) and **Guild** (hiring farmhands and soldiers using `Archer`, `Knight`, `Priest`, etc. from `asset-src/`).
- Expand crop variety (`tomato`, `pumpkin`, `corn`, `sunflower` — 3D models already available in `public/assets/models/`) and daytime/nighttime routines for hired companions.

---

## 7. Engine & Asset Pipeline Rules

- **Strict Engine / Game Split:** Every reusable system (direct controls, pixel-art UI/menu modes, day clock, inventory, combat, grid building, AI roles) belongs in `packages/stapler-engine/` with zero Fortress Meadow-specific IDs or names.
- **100% Declarative & Godot 4 Portable:** All Fortress Meadow maps, crops, placeables, enemies, recruits, audio specs, and UI theme tokens stay declarative in [game.manifest.json](../game.manifest.json), `.tmj` maps, `.dlg` scripts, and locale JSON files — never importing `three` or using `onSceneBuilt` or custom CSS overrides inside `games/fortress-meadow/`.
- **Curated Assets Only:** Raw third-party packs remain in gitignored `games/fortress-meadow/asset-src/`. Only converted, game-ready assets (`.glb`, `.opus`, cropped `.png`) live in `games/fortress-meadow/public/assets/`.
- **Credits Preservation:** Original author and license `.txt` files remain preserved in [docs/credits/](./credits/) and summarized in [CREDITS.md](../CREDITS.md).
