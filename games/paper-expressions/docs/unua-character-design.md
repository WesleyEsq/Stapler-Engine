# Character Design Sheet — Professor Unua

Date: 2026-12-01  
Status: Canonical Reference  
Related: [game-design.md](./game-design.md), [chloe-character-design.md](./chloe-character-design.md), [svg-asset-pipeline.md](../../../docs/svg-asset-pipeline.md)

---

## 1. Canonical Reference & Asset Roles

* **Fixed 2.5D In-Game Sprite Anchor:** [unua.svg](../public/assets/sprites/unua.svg) and [unua_back.svg](../assets-src/sprites/unua_back.svg) (compiled into `unua_sheet.svg`).  
  Preserves Unua's core palette, asymmetric dual antennas, short red hair, open gray-white jacket, red chest circle, dark inner wear/skirt, bare legs, short taupe socks, and dark shoes.
* **Design Touchstone:** Loosely inspired by **Adachi Rei** (utilitarian robotics girl aesthetic, graphic circle motif, flat android frame), while going in its own direction as a grounded Central American field/mechatronics engineer.

---

## 2. Character Identity & Narrative Context

* **Name:** Professor Unua (from *"first"* in Esperanto)
* **Role:** State-funded **mechatronics engineer** and the creator/maintainer of Chloe Relay. An earlier-generation android prototype herself.
* **Age, Build & Height Paradox:**
  * Unua is meant to read as a **conventionally attractive young adult** (`~early-to-mid 20s` presence), **older and more mature** than high-school Chloe—yet she is **roughly the same height as Chloe** (`worldHeight: 2.10` vs. Chloe's `2.05` in [game.manifest.json](../game.manifest.json)) and **completely flat-chested** (no bust, as she is a robot).
  * Selling her adult presence without height or a bust is the central visual rule of her design (see Section 3.1 & 3.4).
* **Hidden Seams vs. Silly Antennas:**
  * Her clothing is deliberately chosen to **cover all her robotic seams and joints** (turtleneck covers neck/collarbone, long sleeves cover shoulders/elbows/wrists, short socks and shoes cover ankles), while leaving her **smooth, completely normal-looking humanlike bare legs**, face, and hands exposed.
  * **Comedic Contrast:** Despite dressing carefully to look like an effortlessly put-together young woman, she is stuck with **two clunky, silly-looking asymmetric antennas** on her head that she dislikes—giving away that she is a first-gen robot and explaining why she disguised Chloe's antenna as a subtle square flower hairpin.
* **Indoors & Cold Immunity:** Because she is a robot and works indoors, she does not care about the cold snowy weather outside and wears no winter coat, scarf, or tights.

---

## 3. Canonical Visual Specification

### 3.1 Selling Young-Adult Proportions (At Chloe's Height & Zero Bust)
Because Unua shares Chloe's petite height tier and has **no bust**, avoid drawing her with juvenile/chibi head-to-torso ratios or swallowing her in baggy outerwear:

* **Head-to-Shoulder & Waist Ratio:** Keep her total standing height on par with Chloe when side-by-side, but make Unua's **head ~5–8% trimmer** relative to her shoulders, give her **cleaner, slightly squarer shoulders**, and place her **skirt waist slightly higher** so her legs read proportionally longer.
* **Neck Visibility:** Always keep a clean gap of **slender neck (covered by her fitted turtleneck) and jacket collar** visible beneath her short hair. Never let her hair or collar bunch up and hide her neck.
* **Posture & Body Language:** Composed, grounded adult bearing—weight shifted casually onto one hip, hands tucked into her work pockets, or holding tools/blueprints with practiced confidence (contrasting with Chloe's sleepy, inward high-school slouch).
* **Articulated Poses:** In standalone concept art or dynamic perspective shots (e.g., foreshortened camera angles), compact `~3.5–4.2` head stylized young-adult proportions may be used for limb/waist articulation as long as the *Paper expressions* linework, cel shading, and no-nose facial style remain consistent.
* **Hands (Distance-Tiered Rule):**
  * **Small 2.5D sprites / far shots:** Simplified oval/mitten hands.
  * **Medium / close-up CGs & dynamic poses:** Clean, simplified **4-finger cartoon hands** (or simplified cel-shaded fingers with soft rounded tips—never hyper-realistic knuckle wrinkles/nails, and **zero** visible robot seams).

### 3.2 Face & Expression
* **Skin Tone:** Pale warm ivory-peach (`#f4e3d7` / `#ffe6d5` family), with a **slightly sharper, cleaner jaw and chin taper** than Chloe's rounder adolescent cheeks.
* **Eyes & Brows:** Dark brown-charcoal (`#483737`) oval eyes set slightly higher on the face with a cleaner horizontal/mature upper lid line, paired with neat, expressive dark-brown brows.
* **Nose:** None.
* **Default Mood:** Composed, dryly attentive, focused, or coolly confident—**conventionally attractive** rather than defaulting to a cartoonish angry scowl.

### 3.3 Haircut & Silly Asymmetric Antennas (Critical — High-Drift Area)
* **Haircut (Custom Above-the-Neck Bixie-Bob):**
  * **Color:** Vivid warm red (`#c83737` family) with clean deeper-red cel shading.
  * **Shape:** **Bob-like rounded volume** through the crown and upper cheeks with swept, choppy bangs across the forehead, tapering into **feathered, textured pixie ends that stop just above the neck** (clearing the black jacket collar).
* **Two Silly Asymmetric Antennas (Opposite Sides):**
  * Keep their silhouette **intentionally blunt, chunky, and slightly goofy/retro**—she resents them, so do **not** redesign them into sleek sci-fi headsets or symmetrical cat ears:
  * **Unua's right side of head (viewer's left in front and 3/4 views):** One chunky dark-brown (`#483737`) **rounded-triangular wedge antenna** protruding from her red hair (`path22` in `unua.svg`).
  * **Unua's left side of head (viewer's right in front and 3/4 views):** One blunt straight **vertical rod antenna** (`#483737`) topped with a **flat oval button/nail-head cap**, rising directly out of her red hair (`path23`/`path25` in `unua.svg`) with **no** triangular mount underneath.
  * *(Left/right placement mirrors only when viewed from behind, as in `unua_back.svg`.)*

### 3.4 Outfit & Defeating the "Blanket" Problem
On a short, flat-chested character, an unstructured coat easily looks like she has a blanket draped over her or is wearing a medical scrub. Enforce these tailoring rules:

* **Field-Technician Work Jacket (Signature Outerwear):**
  * **Style & Cut:** Open **light gray / off-white** (`#cccccc` sleeves, `#e3dedb` / `#dee3db` front panels) **field-technician work jacket** (*sagyougi* / Eisenhower utility blouson)—**not** a medical scrub, **not** a long lab coat, and **not** a formal suit blazer.
  * **Strict Waist / High-Hip Length:** Ends cleanly at the **waist / high hip** with a neat structured hem so it never hangs past her skirt like a blanket. Wearing it open frames a narrow dark vertical column (her turtleneck + skirt waist), giving her a sleek adult silhouette despite having a flat chest.
  * **Black Collar:** Crisp **black / dark-charcoal fold-down work collar** (`#18181b`–`#282424`; `#483737` in legacy SVG) framing the neck opening.
  * **Sleeves & Cuffs:** Practical roomy elbows for engineering work that **taper into neat cuffed/buttoned wrists** (covering wrist seams cleanly; avoid wide floppy bell sleeves in detailed illustrations even though `unua.svg` uses simplified flared triangles at chibi scale).
  * **Pockets:** Practical, flat **rectangular patch/flap work pockets** on the lower front panels (functional for field tools without puffing out her hips).
* **Turtleneck Shirt & Printed Red Circle:**
  * **Turtleneck:** Fitted **dark charcoal / dark warm brown-gray** (`#6c5353` / `#483737` family) **turtleneck shirt** worn smoothly over her flat chest and tucked into her skirt, completely covering neck and collarbone robot seams.
  * **Printed Red Circle (`#ff0000`):** A **plain, non-functional flat red circle printed directly onto the chest of the turtleneck shirt** like a simple graphic badge (positioned on her upper-left chest / viewer's right so it stays clearly visible along the open jacket edge, matching `unua.svg`—**not** a glowing LED, 3D button, or lapel pin on the jacket).
* **Skirt, Normal Bare Legs, Socks & Footwear:**
  * **Skirt:** High-waisted, **unpleated** dark brown/charcoal A-line skirt (`#483737` family).
  * **Legs:** Smooth, completely **normal humanlike bare legs** with **zero visible robotic seams or joints**.
  * **Socks & Shoes:** **Short muted taupe crew/ankle socks** (`#6c5d53`) covering ankle seams, paired with **low rounded dark charcoal shoes / workshop flats** (`#333333`).

---

## 4. Reference Color Palette

Anchored to [unua.svg](../public/assets/sprites/unua.svg) (lighting-adjusted per scene):

* **Hair (vivid warm red):** `#c83737` (shadow: deeper crimson-brown) — Bixie-bob stopping just above the neck.
* **Skin (pale warm ivory):** `#f4e3d7` / `#ffe6d5` — Smooth humanlike skin on face, hands, and bare legs; zero robot seams.
* **Eyes, Brows & Dual Antennas:** `#483737` — Triangle wedge on viewer's left; straight flat-capped rod on viewer's right.
* **Field-Tech Jacket:** `#e3dedb` / `#dee3db` front panels, `#cccccc` sleeves, crisp **black** (`#18181b`–`#282424`) fold-down collar, rectangular work pockets.
* **Turtleneck Shirt:** `#6c5353` / `#483737` — Fitted dark warm charcoal-brown turtleneck (flat chest).
* **Printed Shirt Badge:** `#ff0000` — Flat red circle screen-printed on the shirt chest.
* **Skirt (unpleated):** `#483737` — High-waisted clean trapezoid.
* **Short Socks:** `#6c5d53` — Muted warm taupe ankle/crew socks.
* **Shoes:** `#333333` — Low rounded dark charcoal work shoes/loafers.
* **Paper Cutout Border (SVG):** `#f9f9f9` — In-game 2.5D sprites only.

---

## 5. Audit of Existing CGs & Concept Art

* **[cg_unua_desk_chloe.png](../public/assets/cgs/cg_unua_desk_chloe.png):**
  * **Needs Revision:** Depicts Unua scowling in a collared button-up and lab-coat/blazer lapel with the red dot pinned on the jacket rather than printed on a turtleneck, and places a dark triangle on the viewer's left while her height/adult proportions and field-tech jacket cut were not yet finalized.
* **[concept_chloe_and_unua_workshop.png](../assets-src/concept-art/concept_chloe_and_unua_workshop.png):**
  * **Early Exploration Note:** Captures the warm workshop mood, asymmetric antennas, black collar, and dark turtleneck, but drew Unua noticeably taller than Chloe with a pocketless bomber and placed the red dot on the jacket panel instead of printed on the shirt with rectangular work pockets. Use Section 3 above as the canonical spec going forward.

---

## 6. Quick Do / Don't Checklist

* **DO** keep Unua in the **same petite height tier as Chloe** (`~2.10` vs. `2.05`) and **flat-chested**, selling her young-adult age through a trimmer head ratio, exposed neck/collar gap, sharper jaw taper, mature eye/brow placement, and confident posture.
* **DO** give her a vivid red **bixie-bob** (bob volume on top + choppy pixie ends stopping **just above the neck**).
* **DO** keep both **silly asymmetric antennas** clunky and distinct: **triangular wedge on her right (viewer's left)** and **straight nail-head vertical rod on her left (viewer's right)** with no mount under the rod.
* **DO** draw an open, **waist/high-hip-length gray-white field-technician jacket** with a **black fold-down collar**, **rectangular work pockets**, and **tapered/cuffed wrists** so it never looks like a blanket or scrub.
* **DO** put a fitted **dark turtleneck** underneath with a **plain flat red circle printed directly on the shirt chest**.
* **DO** keep **zero visible robot seams** (covered by turtleneck, sleeves, and short socks) and **smooth normal bare legs**.
* **DON'T** give her a bust, make her tower over Chloe, or draw her with juvenile chibi baby-cheeks.
* **DON'T** draw a long lab coat, medical scrub, floppy bell sleeves, or baggy coat that hides her waist like a blanket.
* **DON'T** turn the printed red shirt circle into a glowing 3D LED, metallic pin, or jacket lapel badge.
* **DON'T** mirror her antennas, add a second triangle under the rod antenna, or redesign them into sleek futuristic cyberware.
* **DON'T** add exposed mechanical joints/seams to her hands, neck, or bare legs.
