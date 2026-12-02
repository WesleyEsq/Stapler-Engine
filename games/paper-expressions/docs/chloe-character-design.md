# Character Design Sheet — Chloe Relay

Date: 2026-11-30  
Status: Canonical Reference  
Related: [game-design.md](./game-design.md), [unua-character-design.md](./unua-character-design.md), [svg-asset-pipeline.md](../../../docs/svg-asset-pipeline.md)

---

## 1. Canonical Reference & Asset Roles

* **Fixed 2.5D In-Game Sprite & Portrait Anchor:** [Chloe.svg](../assets-src/concept-art/Chloe.svg), [chloe.svg](../public/assets/sprites/chloe.svg) (compiled into `chloe_sheet.svg`), and Chloe's SVG dialogue portraits ([public/assets/portraits/](../public/assets/portraits/)).  
  These preserve Chloe's true canonical design: a **short inward-curling bob with exactly three bangs** and her **square flower antenna** hairpin.
* **Illustrated CG Reference (`cg_unua_desk_chloe.png`):** Standing hallway Chloe in [cg_unua_desk_chloe.png](../assets-src/concept-art/portraits/cg_unua_desk_chloe.png) serves as the proportional/shading reference for illustrated CGs (slender build, coat drape, palette, and lighting), **except** where it and earlier CGs drifted to a round spiral rose instead of her **square flower antenna** (see Section 5).

---

## 2. Character Identity & Narrative Context

* **Name:** Chloe Relay
* **Role:** Protagonist of *Paper expressions* — an android created by Professor Unua as part of a state-backed program to infiltrate everyday human society in a cooled, lightly snowy, underpopulated **Central American** country.
* **Surface vs. Reality:** Visually warm-toned and humanlike on the outside—except her **square flower** hairpin is **actually an external antenna** disguised as an accessory. Her internal robotics (wiring, metal joint structure, detached shell panel) remain hidden until damaged after her stair fall ([cg_chloe_stair_fall_robot.png](../assets-src/concept-art/environments/cg_chloe_stair_fall_robot.png)).
* **Personality & Bearing:** Sleepy, quiet, slightly distant, understated **high school student** earnestly trying to blend into chilly everyday high school life without drawing attention. Cannot eat or drink (including hot drinks in cold weather).
* **Default Mood:** Calm, low-battery, gently warm — *"soft expression and barely smiling."*

---

## 3. Canonical Visual Specification (`cg_unua_desk_chloe.png`)

### 3.1 Proportions & Silhouette
* **Height Ratio & Build:** ~2.3–2.5 heads tall (petite storybook-chibi proportions) with a **slender, slightly thin frame** — narrow shoulders, trim gently flared silhouette, and slender straight legs. Avoid making her head, torso, or coat look chunky or overly wide, and keep her scaled naturally against surrounding environments.
* **Overall Shape:** Rounded head over a trim, gently flared A-line coat/skirt trapezoid and slender, straight legs.
* **Posture:** Relaxed, unhurried stance; arms hang naturally at a soft outward angle following the coat drape.
* **Hands (Distance-Tiered Rule):**
  * **Wide / far shots & small 2.5D sprites:** Simplified **mitten-like hands** (rounded palm + thumb silhouette) so they read cleanly at small scale.
  * **Medium / close-up CGs & expressive portraits:** Soft, simplified **4-finger cartoon hands** (rounded thumb + 3 soft stubby fingers, no knuckles, nails, or anatomical detail) when gesture clarity matters.
  * **Never** realistic 5-finger hands.

### 3.2 Face & Default Expression
* **Skin Tone:** Warm muted peach-beige (`#deaa87` family), softly rounded jaw and cheeks, tiny shadowed neck visible under the chin.
* **Eyes (Signature Feature):** **Half-lidded, sleepy dark brown-charcoal oval eyes** (`#483737`) with flat/slightly drooping upper lids. Do not default to wide, bright, fully open ovals except for deliberate reactive expressions (e.g. `surprised`).
* **Eyebrows:** Short, thin, relaxed horizontal/softly arched dark-brown strokes sitting neatly above the eyelids.
* **Nose:** None.
* **Mouth:** Tiny, gentle, barely-there upward curve — a soft quiet smile (not a flat frown or wide grin in her default state).

### 3.3 Hair & Square Flower Antenna (Critical — High-Drift Area)
Chloe's hair is the **most common point of failure** in AI generations and off-model sketches, which tend to pull her toward either a **stiff flat helmet bob**, **messy shaggy/spiky hair**, or an off-model **round spiral rose**. Her actual hair in `Chloe.svg` and her SVG portraits has a clear, deliberate silhouette:

* **Hair Color & Texture:** Warm copper-orange (`#c87137` family) with soft deeper copper shading along the shaded crown/back. The hair reads as **soft, smooth, and cohesive** — minimal interior lines and **no** messy stray strands, frizz, or shaggy tufts.
* **Forehead Bangs (Exact Count):** **Exactly three** soft, rounded bangs resting across her forehead — three distinct gentle locks curving down from the crown. Not two, not four, not sharp jagged/sawtooth spikes, and not a blunt flat fringe.
* **Overall Silhouette (Short Inward-Curling Bob):**
  * **Short inward-curling bob:** Smoothly rounded crown flowing down both sides of her face (keeping her **ears covered**) and **curling inward** around her cheeks and chin/jawline (`Chloe.svg` side-lock curve).
  * Soft, cozy drape rather than a stiff outward-flaring or boxy helmet shape, and never messy spiky anime ends.
* **Square Flower Antenna (`hairpin_flower`):**
  * **Exact Placement:** Always pinned on **Chloe's right temple (viewer's left in front and 3/4 views)** — mirroring to viewer's right only when viewed from behind (`chloe_back.svg`).
  * **Function & Appearance:** Secretly **Chloe's external antenna**, disguised as a **square geometric flower** — a crisp dark-crimson square emblem (`#800000` outer square with a tilted `#550000` inner detail) backed by a **small dark olive-green square leaf** (`#225500`), matching `Chloe.svg`. **Not** a round spiral rose.

### 3.4 Outfit & Footwear
* **Coat (Signature Garment):**
  * **Silhouette:** Flared **A-line / cape-like** crimson winter coat (`#880000`–`#a40000` family) draping smoothly from narrow shoulders into a gentle bell shape. **Never** tight-fitted, boxy, or tailored like a blazer.
  * **Details:** **No pockets.** Gently **scalloped / split front bottom hem** meeting in a subtle inverted-V dip at the center. A single vertical column of **5 small dark-red buttons** down the center front.
  * **Collar & Cuffs:** Compact, neat **matte black (`#18181b`–`#222226`) rounded collar** hugging the neck, and matching **thin matte black cuff bands** at the wrists (black, **not** dark red/brown, and not oversized rolled fur/wool cuffs). *(The fixed `Chloe.svg` sprite keeps its legacy `#280b0b` fill as-is.)*
* **Skirt:** Plain, **unpleated** A-line dark olive-brown winter skirt (`#483e37` family), knee/mid-thigh length with clean trapezoid silhouette.
* **Tights / Legs:** Slender straight legs in muted warm taupe-brown opaque tights/leggings (`#6c5d53` family).
* **Footwear:** **Low, sleek dark charcoal (`#333333`) rounded shoes / ankle flats** with a clean quarter-arch wedge profile matching `Chloe.svg` — **not** tall bulky mid-calf brown boots.

### 3.5 Line Art & Shading Style (Illustrated CGs & Portraits)
* **Outlines:** Subtle, thin dark-brown / color-harmonized outlines (hair keeps softer, minimal interior linework).
* **Shading:** Clean 2-tone cel/flat shading (base fill + gentle ambient/cast shadows on the shaded hair side, beneath the chin, beneath the skirt hem, and along coat folds).

### 3.6 CG Framing, Head Variety & Lighting Rules
* **Bottom ~30% Dialogue-Box Safe Zone:** The HTML/CSS dialogue box (`dialogueMinHeight: 9.4em` + bottom padding) covers roughly the bottom **25–30%** of a 16:9 CG. Keep key storytelling subjects (Chloe's face, pose, and story props like her detached foot) above `y ≈ 70%`, leaving the lower strip as open ground/road/floor.
* **Break "Copy-Paste Head" Repetition:** Vary camera angle, head pitch/yaw, posture, and natural hair gravity across CGs (e.g., looking genuinely downward with soft forward-falling side locks, or sharper 3/4 turns) rather than repeating the same upright 3/4 head silhouette in every scene.
* **Directional Contrast:** Favor one clear primary light source (e.g., desk lamp or stairwell window shaft) against genuinely dim, obscure background shadows rather than evenly flat-lit rooms.

---

## 4. Reference Color Palette

Anchored to `Chloe.svg` and matched in `cg_unua_desk_chloe.png` (lighting-adjusted per scene):

* **Hair (soft copper-orange):** `#c87137` (shadow: warm deeper copper) — Short **inward-curling bob** with **exactly 3 bangs** across the forehead.
* **Skin:** `#deaa87` (shadow: subtle warm taupe shadow) — Soft cast shadow under chin.
* **Eyes & Brows:** `#483737` — Dark brown-charcoal, not harsh `#000000`.
* **Square Flower Antenna:** `#800000` (inner detail: `#550000`) — Geometric square flower backed by `#225500` leaf.
* **Winter Coat:** `#a40000` / `#880000` (shadow: `#780000` / `#4d0000`) — Deep cozy crimson, 5 dark-red buttons.
* **Collar & Cuffs:** `#18181b`–`#222226` — Matte black compact collar and thin wrist cuffs (not dark red; legacy `Chloe.svg` keeps `#280b0b`).
* **Skirt (unpleated):** `#483e37` (shadow: darker olive-brown) — Clean A-line trapezoid.
* **Tights / Leggings:** `#6c5d53` (shadow: subtle hem shadow) — Warm muted taupe-brown.
* **Shoes / Flats:** `#333333` (shadow: dark charcoal) — Low rounded profile.
* **Paper Cutout Border (SVG):** `#f9f9f9` — In-game 2.5D sprites only.

---

## 5. Audit of Existing CGs (Known Off-Model Drift)

Use [Chloe.svg](../assets-src/concept-art/Chloe.svg) / [chloe.svg](../public/assets/sprites/chloe.svg) + Section 3 above when creating or revising Chloe CGs. The existing CGs below match Chloe's build, palette, and outfit, but still need a pass for the hair/antenna update:

### [cg_unua_desk_chloe.png](../public/assets/cgs/cg_unua_desk_chloe.png) *(and [concept-art copy](../assets-src/concept-art/portraits/cg_unua_desk_chloe.png))*
* **What Matches:** Slender proportions, half-lidded eyes, 3 bangs, flared crimson coat, olive skirt, and low charcoal shoes.
* **Needs Revision:** Chloe's hairpin is currently drawn as a **round spiral rose** instead of her **square flower antenna**, and her bob ends could curl inward more distinctly. *(Also note: Professor Unua in this CG needs updating to match [unua-character-design.md](./unua-character-design.md)—young-adult field-technician jacket with black collar and rectangular pockets over a dark turtleneck with a printed red circle, rather than a scowling lab-coat look.)*

### [cg_chloe_bus_stop.png](../public/assets/cgs/cg_chloe_bus_stop.png) *(and [concept-art copy](../assets-src/concept-art/environments/cg_chloe_bus_stop.png))*
* **What Matches:** Overall framing, 3 bangs, half-lidded sleepy eyes, flared buttoned crimson coat, unpleated olive skirt, mitten hands, and low dark charcoal-black shoes.
* **Needs Revision:** Hairpin is currently drawn as a **round spiral rose** instead of her **square flower antenna**, and the bob should curl inward cleanly. *(Future background pass can also lean toward Central American urban architecture.)*

### [cg_chloe_stair_fall_robot.png](../assets-src/concept-art/environments/cg_chloe_stair_fall_robot.png)
* **What Matches:** Stairwell framing/lighting, ~37% open bottom floor safe zone, slender build, downward head pitch, 3 bangs, flared 5-button crimson coat, unpleated olive skirt, low charcoal shoes, and cleanly detached foot with minimal wires.
* **Needs Revision:** Hairpin is currently drawn as a **round spiral rose** instead of her **square flower antenna**, and the bob should curl inward.

### Window Snow-Owl Sequence (`owl_01_peek` → `owl_02_approach` → `owl_03_gone`)
* **Pipeline:** Built with the layered Python CG compositor (`tools/cg/`) so empty room/window background plates, Chloe, and the snowy owl stay pixel-locked across beats (peeking from behind Chloe's head → carefully approaching the owl → owl startled away with identical room/framing). Ensure Chloe layers use her **square flower antenna** and **inward-curling bob with 3 bangs**.

---

## 6. Quick Do / Don't Checklist

* **DO** keep her ~2.3–2.5 heads tall with a **slender, slightly thin build** (not wide/chunky) and no nose.
* **DO** use simplified **mitten hands** in wide/far shots and **soft 4-finger cartoon hands** in medium/close-up CGs (never realistic 5-finger hands).
* **DO** default to half-lidded sleepy eyes, relaxed brows, and a tiny soft smile.
* **DO** give her a **short inward-curling bob** with **exactly three rounded bangs** on her forehead and covered ears (avoiding stiff outward-flaring ends or messy/spiky strands).
* **DO** draw her **square geometric flower antenna** (dark-crimson square with small olive-green leaf, matching `Chloe.svg`) on **her right temple (viewer's left in front/3/4 views; viewer's right in back views)**.
* **DO** draw a flared A-line crimson coat with scalloped split hem, 5 small center buttons, compact **black** collar, thin **black** cuffs, and **no pockets**.
* **DO** pair an **unpleated** olive-brown A-line skirt with taupe tights and **low rounded charcoal shoes**.
* **DON'T** turn her hair into a stiff outward helmet bob, messy/shaggy/spiky strands, or give her other than **3** bangs.
* **DON'T** replace her **square flower antenna** with a round spiral rose, and don't flip it to viewer's right in front/3/4 views.
* **DON'T** add coat pockets, bulky rolled cuffs, dark-red collars/cuffs, skirt pleats, realistic 5-finger hands, exposed ears, or tall brown boots.
* **DON'T** expose internal wiring/robotic joints on Chloe's undamaged default look (only her disguised square flower antenna is visible until her stair fall).
