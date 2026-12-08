# Fortress Meadow — Game Design Document

Related docs:
- [CREDITS.md](../CREDITS.md) — Asset attributions & licenses (preserved raw `.txt` files in [docs/credits/](./credits/))
- [architecture.md](../../../docs/architecture.md) — `@stapler/engine` architecture & declarative rules

---

## 1. Core Idea & Genre

- **Title:** Fortress Meadow
- **Genre:** Farming Simulation / Automation / Wave Defense Strategy (*Stardew Valley* meets *Factorio* under a roguelite-style economic deadline)
- **One-Line Pitch:** Grow fast-maturing crops, play a fluctuating market, defend your fields from afternoon raiders, and gradually automate your entire homestead before the bank auctions off your farm at the end of the month.

### The Hook
You start with a working plot of land and a modest pool of starting cash, but your farm carries an escalating **monthly payment deadline**. Miss the monthly target and the farm goes to auction. Early on you can survive by tilling, watering, harvesting, and fighting off raiders by hand with a stamina bar — but as the monthly quota climbs (and your growing income draws heavier afternoon raids), manual labor stops scaling. To survive later months, you must reinvest your profits into **farm automation** and **automated perimeter defenses**.

---

## 2. Theme, Visual Direction & UI

The visual direction is anchored directly by the curated low-poly 3D + pixel-art 2D asset packs in `asset-src/` (only selected, converted files are promoted into [assets/](../assets/)):

- **2.5D Diorama World:** Flat-shaded low-poly 3D farm buildings (red barns, silos, windmills, well), garden beds, fences, and northern forest framing rendered on a Tiled `.tmj` ground grid with dynamic directional lighting and shadows.
- **Pixel-Art Characters:** Crisp, nearest-neighbor 2D pixel-art `PaperSprite` characters standing upright on the 3D ground plane — a **Swordsman** protagonist defending the homestead against a 4-tier roster of **Skeleton** raiders (`Skeleton`, `Skeleton Archer`, `Armored Skeleton`, and `Greatsword Skeleton`). Additional hero and monster classes in the pack (`Archer`, `Wizard`, `Knight`, `Priest`, `Slime`, etc.) remain available for future classes, hired guards, Town NPCs, and biome raids.
- **Stylized Pause Menu:** Rather than a generic flat overlay, the pause menu is styled as a cohesive in-world homestead ledger / wooden pause screen formatted to match Fortress Meadow's cozy-fantasy palette and typography (configured declaratively through Stapler Engine's `UiThemeConfig`). Opening the pause menu freezes the day timer and simulation and transitions the music to `journey`.

---

## 3. Core Gameplay Loop

Each **Month** consists of a fixed set of **Days** leading up to **Auction Day**. Every day runs through a structured cycle driven by a **real-time day timer**:

1. **Morning & Workday (Timed Farm Phase):**
   - A visible day clock counts down toward the afternoon raid window.
   - Spend **Stamina** to till soil, plant seeds, water crops, harvest mature produce, drop crops into the **Sell Box**, and place structures/defenses.
   - Check the **Market Tab** at any time to see today's fluctuating crop prices and decide whether to ship now or hold produce for a better day.
2. **Town Visit (Clock Paused):**
   - Walk to the nearby **Town** scene to buy seeds, tools, weapons/ammo, turret blueprints, and automation parts.
   - **Time pauses while in Town**, giving the player a low-stress breathing window to shop, check prices, and plan upgrades without burning their workday clock.
3. **Afternoon / Dusk (Enemy Raid Phase):**
   - Near the end of the workday, enemy waves (**Skeletons**, escalating across `Skeleton` → `Skeleton Archer` → `Armored Skeleton` → `Greatsword Skeleton`) spawn at the farm perimeter.
   - **Income-Scaled Threat:** Raid intensity scales with the player's recent income / farm value — making more money draws bigger raids, creating a natural push-and-pull between expanding crops and investing in defense.
   - Enemies attempt to trample/destroy crops, break structures, and overwhelm the player.
   - Defend manually with the **Swordsman's** melee combo kit in early days, then layer in **turrets**, **fences/walls**, and defensive layouts as the farm expands.
4. **End of Day & Night Settlement:**
   - Surviving watered crops advance their fast growth stages.
   - Everything placed in the **Sell Box** is sold at that day's market prices and added to your cash balance.
   - Stamina refills, tomorrow's randomized market prices roll, and the monthly countdown advances by 1 day.
5. **End of Month (Foreclosure Auction Check):**
   - If your cash meets or exceeds the monthly quota, the payment is deducted, the next month begins with a higher target, and your automated farm carries forward.
   - If you fall short, the farm is sold at auction (run ends).

---

## 4. Core Systems & Mechanics

| System | Design Summary |
|---|---|
| **Day Timer & Turn Settlement** | Real-time workday timer transitions daytime → afternoon raid → night settlement; clock pauses automatically inside Town and while the Pause Menu is open. |
| **Stamina & Inventory** | Manual farm actions (till, plant, water, harvest) and manual attacks consume stamina. Inventory holds seeds, harvested crops, tools/weapons, and placeables. |
| **Fast-Growing Crops** | Crops mature in just a few days (e.g., 2–3 days for Onions) so players experience multiple harvest-and-market cycles per month. |
| **Market Tab & Sell Box** | Daily randomized/fluctuating prices per crop give strategic tension between shipping immediately for cash flow vs. holding for price spikes. Crops only convert to gold via the physical Sell Box. |
| **Monthly Auction Quota** | Starting funds cover initial seeds and setup. Each month raises the required payout to keep the deed. |
| **Combat & Defense** | Afternoon raids spawn Skeletons scaled by income (progressing through melee, archer, armored, and greatsword boss tiers). Player starts with the Swordsman's melee attacks and unlocks ranged turrets and perimeter walls to hold larger fields. |
| **Farm Automation** | Mid-to-late game machines (sprinklers, auto-planters, harvesters, transport/collection into the Sell Box) relieve the stamina bottleneck so the player shifts from manual laborer to farm engineer. |
| **Audio Direction** | **Farm Daytime BGM:** `regrowth wip` · **Pause Menu BGM:** `journey` · **Enemy Raid BGM:** `boss battle` (with bonus tracks `town`, `shop`, `start`, `blossom`, `yeahhhhh yuh` available as Town/UI expand). All shipped as compressed `.opus` (+ fallback) rather than raw `.wav`. |

---

## 5. Staged Milestones (Start Tiny!)

### Milestone 1 — The Onion MVP
Prove the core simulation loop with zero combat or automation bloat:
- Single farm map (`.tmj`) with a small tillable patch, farmhouse landmark, and a physical **Sell Box**.
- **One crop:** Onions (seed → sprout → mature → harvest).
- **Stamina bar**, basic **Inventory**, **Day Timer** + manual sleep/end-day, **Market Tab** with fluctuating Onion price, and **Sell Box** payout.
- **Stylized Pause Menu** with `journey` pause BGM and `regrowth wip` farm BGM.
- **MVP Win Condition:** Grow, harvest, and sell your first onion (plus survive a short test quota).

### Milestone 2 — Afternoon Raid & Combat
- Afternoon/dusk phase trigger tied to the day timer with BGM swap to `boss battle`.
- Skeleton waves scaled by income/farm value, targeting crops and the player (starting with `Skeleton` and `Skeleton Archer`, scaling up to `Armored Skeleton` and `Greatsword Skeleton`).
- Player melee combat (**Swordsman** slash/combo kit) and first basic placeable **Arrow Turret** (`arrow_01` projectile) + defensive fence.

### Milestone 3 — Town, Monthly Quota & Early Automation
- Connected **Town** room where the day timer pauses, with a shop NPC to buy seeds, turrets, and upgrades (`town` / `shop` BGM).
- Full **Monthly Auction** loop with escalating targets and pass/fail screens.
- Additional crops (`tomato`, `pumpkin`, `corn`, `sunflower` — models already available in `asset-src/`) and first automation blocks (sprinkler / auto-harvester).

---

## 6. Engine & Asset Pipeline Rules

- **Strict Engine / Game Split:** New reusable gameplay systems (day clock, grid farming state, inventory/economy hooks, `pixelArt` nearest-neighbor texture mode, pause-menu BGM switching) belong in `packages/stapler-engine/` with zero Fortress Meadow identifiers.
- **Declarative & Godot 4 Portable:** All Fortress Meadow maps, crop definitions, market tables, audio specs, and UI theme tokens stay declarative in `game.manifest.json`, `.tmj`, and locale JSON files.
- **Curated Assets Only:** Raw itch.io downloads stay inside the gitignored `games/fortress-meadow/asset-src/` directory. Only converted, game-ready subsets (`.glb`, `.opus`/`.mp3`, cropped `.png`) are placed in `games/fortress-meadow/assets/` (or `public/assets/` once the Vite package is scaffolded).
- **Credits Preservation:** Original author and license `.txt` files are preserved in [docs/credits/](./credits/) and summarized in [CREDITS.md](../CREDITS.md).
