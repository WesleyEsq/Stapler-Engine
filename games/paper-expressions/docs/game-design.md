# *Paper expressions* — Game Design Overview

Related: [chloe-character-design.md](./chloe-character-design.md), [unua-character-design.md](./unua-character-design.md), [architecture.md](../../../docs/architecture.md), [svg-asset-pipeline.md](../../../docs/svg-asset-pipeline.md)

---

## 1. Premise & Setting

*Paper expressions* is a focused ~15-minute 2.5D point-and-click / visual-novel prologue set in **Central America** after global cooling brought cold weather and light snow to the tropics—and caused a severe decline in the human population.

The story follows a day in the life of **Chloe Relay**, a sleepy android going from her apartment to her **high school** computer science class, who falls downstairs and reveals to the player that she is a robot. She then goes about her chilly day trying to blend in without getting caught, attending class, and returning home, where she is greeted by the professor who invented her.

> Chloe is an android built to infiltrate everyday society as part of a state-backed scheme to repopulate the cold, underpopulated Central American country with robots.

---

## 2. Target Environments & Prologue Goals

1. **Prologue Loop:** The character moves scene-to-scene through a compact day cycle across 6 target environments (plus illustrated VN intro/outro scenes):
   - High-floor tower apartment hallway (`apt_hallway_high`)
   - Lower-floor tower apartment hallway (`apt_hallway_low` — similar layout, different doors)
   - Front road (`front_road` — cold exterior street with light snow patches)
   - High school grounds / campus (`campus` — chilly outdoor high school grounds with light snow)
   - Classroom (`classroom`)
   - Apartment interior (`apt_interior`)
2. **Design Goals:**
   - Traverse every environment via walk-over zones, door interactions, and `.dlg` `@transition` directives.
   - Showcase multi-NPC dialogue, portrait expression swaps, and conditional `@if`/`@set` story flags.
   - Demonstrate a full day cycle and battle-test Stapler Engine's declarative JSON/Tiled/SVG architecture.

---

## 3. Visual Art Direction & Asset Workflow

* **Style Anchor:** Lineless, flat-shaded geometric vector shapes inside a crisp `#f9f9f9` paper-cutout border (anchored by [Chloe.svg](../assets-src/concept-art/Chloe.svg) and [unua.svg](../public/assets/sprites/unua.svg)), authored natively in Inkscape SVGs (`viewBox="0 0 100 100"`, shoes/boots anchored cleanly near `y = 96` for consistent 3D grounding) and contrasted against cool, lightly snowy exterior environments and warm interior lighting.
* **Authoring Split (Human-First + AI-Assisted):**
  - **Main Characters:** Designed by hand in Inkscape by the developer, then rigged into semantic groups, lightly polished, bordered, and given simple puppet walk/idle animations and facial expressions through `tools/svg/` with developer feedback checkpoints.
  - **Background NPCs:** Built by decorating a shared pre-rigged base mannequin (`tools/svg/templates/base_npc.svg`) with winter clothing, hair, and palettes rather than drawing figures from scratch.
* **Character Variety:** Characters share the same clean geometric paper-cutout language and flat shading while staying visually distinct through varied heights, silhouettes (winter coats, scarves, skirts, engineer jackets), hairstyles, signature eye/brow geometry, and distinct color palettes legible against pale snow.

---

## 4. Cast

### Main Character: Chloe Relay
* **Role:** A warm-toned android, extremely humanlike—aside from her **square flower** hairpin, which is secretly an antenna. Her internal robotics are uncovered after her stair fall.
* **Personality:** Sleepy, quiet, slightly distant personality, trying (and awkwardly struggling) to fit into cold everyday **high school** life without standing out. Soft expression and barely smiling.
* **Quirk:** Cannot eat or drink (including hot drinks in the cold weather), which creates awkward problems for maintaining normalcy.
* **Canonical Visual Notes:** Hand-drawn [chloe.svg](../public/assets/sprites/chloe.svg) and the in-game portraits reflect her **short inward-curling bob with exactly three bangs** and **square flower antenna** on her right temple (viewer's left). Full visual spec and CG revision notes: [chloe-character-design.md](./chloe-character-design.md).

### Supporting Cast
* **Professor Unua:** Named after *"first"* in Esperanto — an earlier-generation robot herself (loosely inspired by Adachi Rei), working indoors as a state-funded **mechatronics engineer**. Although she shares Chloe's petite sprite height tier (`worldHeight: 2.10` vs. `2.05`) and is **flat-chested**, she is proportioned and carried as a **conventionally attractive young adult** (older than high-school Chloe). Her outfit intentionally **covers her robotic seams** while leaving smooth, normal-looking bare legs exposed (she is indoors and unaffected by the cold): an open, waist/high-hip-length **gray-white field-technician jacket** with a **black collar**, **rectangular work pockets**, and cuffed wrists, worn over a fitted **dark turtleneck shirt with a plain flat red circle printed on the chest**, an unpleated dark skirt, short taupe socks, and dark shoes. Contrastingly, she is stuck with **two comically blunt asymmetric antennas** she dislikes (a triangular wedge on her right / viewer's left, and a straight flat-tipped rod on her left / viewer's right) set in a **vivid red above-the-neck bixie-bob** (bob volume with choppy pixie ends). Full visual spec: [unua-character-design.md](./unua-character-design.md); sprite anchor: [unua.svg](../public/assets/sprites/unua.svg).
* **Ada Nudos:** A friendly **high school** classmate who invites Chloe to lunch and has to do a group project with her. Wears a green beret, oversized round glasses, messy orange hair with a pencil tucked behind her ear, a mint-green collared shirt, dark flat skirt, white socks, brown shoes, and a tan crossbody satchel.
* **Professor Turrialba:** Chloe's **high school** computer science / programming teacher, an older guy with a beard who assigns tons of work.
