# Character Design Sheet — Chloe Relay

Date: 2026-11-30  
Status: Canonical Reference  
Related: [1-Stapler_Engine.md](../software_specifications/1-Stapler_Engine.md), [svg-asset-pipeline.md](../tools/svg-asset-pipeline.md)

---

## 1. Canonical Reference & Asset Roles

* **Canonical Illustrated Model (Target Design):** Chloe standing in the left hallway doorway of [cg_unua_desk_chloe.png](../../Concept%20Art/Portraits/cg_unua_desk_chloe.png).  
  All future CGs, dialogue portraits, expression sheets, and external artist briefs **must** match this exact version of Chloe.
* **Fixed 2.5D In-Game Sprite Anchor:** [Concept Art/Chloe.svg](../../Concept%20Art/Chloe.svg) and [games/paper-expressions/public/assets/sprites/chloe.svg](../../games/paper-expressions/public/assets/sprites/chloe.svg) (compiled into `chloe_sheet.svg`).  
  The existing SVG sprite stays as-is. Hallway Chloe in `cg_unua_desk_chloe.png` is the direct illustrated refinement of this SVG, preserving its silhouette, garment construction, and palette while refining proportions, bangs, rose detail, buttons, and facial expression.

---

## 2. Character Identity & Narrative Context

* **Name:** Chloe Relay
* **Role:** Protagonist of *Paper expressions* — an android created by Professor Unua as part of a state-backed program to infiltrate everyday human society in a cooled, lightly snowy, underpopulated equatorial country.
* **Surface vs. Reality:** Visually warm-toned and completely humanlike on the outside (unlike Unua, Chloe has **no** visible antennae or exposed hardware). Her robotic internals (wiring, metal joint structure, detached shell panel) are only revealed when damaged after her stair fall ([cg_chloe_stair_fall_robot.png](../../Concept%20Art/Environments/cg_chloe_stair_fall_robot.png)).
* **Personality & Bearing:** Sleepy, quiet, slightly distant, understated, and earnestly trying to blend into chilly everyday university life without drawing attention. Cannot eat or drink (including hot drinks in cold weather).
* **Default Mood:** Calm, low-battery, gently warm — *"soft expression and barely smiling."*

---

## 3. Canonical Visual Specification (`cg_unua_desk_chloe.png`)

### 3.1 Proportions & Silhouette
* **Height Ratio & Build:** ~2.3–2.5 heads tall (petite storybook-chibi proportions) with a **slender, slightly thin frame** — narrow shoulders, trim gently flared silhouette, and slender straight legs. Avoid making her head, torso, or coat look chunky or overly wide, and keep her scaled naturally against surrounding environments.
* **Overall Shape:** Rounded head over a trim, gently flared A-line coat/skirt trapezoid and slender, straight legs.
* **Posture:** Relaxed, unhurried stance; arms hang naturally at a soft outward angle following the coat drape.
* **Hands:** Simplified **mitten-like hands** (rounded palm + thumb silhouette, no individually articulated 5 fingers), consistent with both `Chloe.svg` and Unua's hands in the same CG.

### 3.2 Face & Default Expression
* **Skin Tone:** Warm muted peach-beige (`#deaa87` family), softly rounded jaw and cheeks, tiny shadowed neck visible under the chin.
* **Eyes (Signature Feature):** **Half-lidded, sleepy dark brown-charcoal oval eyes** (`#483737`) with flat/slightly drooping upper lids. Do not default to wide, bright, fully open ovals except for deliberate reactive expressions (e.g. `surprised`).
* **Eyebrows:** Short, thin, relaxed horizontal/softly arched dark-brown strokes sitting neatly above the eyelids.
* **Nose:** None.
* **Mouth:** Tiny, gentle, barely-there upward curve — a soft quiet smile (not a flat frown or wide grin in her default state).

### 3.3 Hair & Rose Hairpin (Critical — High-Drift Area)
Chloe's hair is the **most common point of failure** in AI generations and off-model sketches, which tend to pull her toward either a **generic blunt helmet bob** or **messy, shaggy, spiky hair**. Her actual hair in `cg_unua_desk_chloe.png` (and `Chloe.svg`) sits carefully between those two extremes:

* **Hair Color & Texture:** Warm copper-orange (`#c87137` family) with soft deeper copper shading along the shaded crown/back. The hair reads as **soft, smooth, and cohesive** — minimal interior lines and **no** messy stray strands, frizz, or shaggy tufts.
* **Forehead Bangs (Signature Detail):** **Three soft, wavy bangs** resting across her forehead — three gentle, rounded, undulating locks/waves curving naturally down from the crown. Not sharp jagged/sawtooth spikes, not a blunt flat fringe, and not messy parted strands.
* **Overall Silhouette (Bob-Length, Not a Generic Bob):**
  * Smoothly rounded crown flowing gently down both sides of her face, keeping her **ears covered**.
  * Soft, slightly asymmetrical fullness along the outer cheek curve (especially on the rose side), giving the hair a cozy, gentle drape rather than a stiff bowl-like shell.
  * Ends around chin/collarbone length (roughly bob length), finishing in **soft, gently tapered curved ends** that tuck slightly around the jaw and rest softly behind the neck — distinct from both a rigid blunt-cut pageboy bob and messy spiky anime ends.
* **Rose Hairpin (Exact Placement):**
  * Always pinned on **Chloe's right temple (viewer's left in front and 3/4 views)** — mirroring to viewer's right only when viewed from behind (`chloe_back.svg`).
  * **Appearance:** Layered dark crimson/burgundy spiral rose (`#800000` / `#550000`) with **small dark olive-green leaves** (`#225500`) peeking out at opposite corners behind the petals.

### 3.4 Outfit & Footwear
* **Coat (Signature Garment):**
  * **Silhouette:** Flared **A-line / cape-like** crimson winter coat (`#880000`–`#a40000` family) draping smoothly from narrow shoulders into a gentle bell shape. **Never** tight-fitted, boxy, or tailored like a blazer.
  * **Details:** **No pockets.** Gently **scalloped / split front bottom hem** meeting in a subtle inverted-V dip at the center. A single vertical column of **5 small dark-red buttons** down the center front.
  * **Collar & Cuffs:** Compact, neat **dark brown-black (`#280b0b`) rounded collar** hugging the neck, and matching **thin dark brown-black cuff bands** at the wrists (not oversized rolled fur/wool cuffs).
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

| Feature | Base Hex | Shadow / Accent Hex | Notes |
| :--- | :--- | :--- | :--- |
| Hair (soft copper-orange) | `#c87137` | Warm deeper copper | Soft, smooth crown/sides; 3 wavy forehead bangs; gently tapered chin-length ends |
| Skin | `#deaa87` | Subtle warm taupe shadow | Soft cast shadow under chin |
| Eyes & Brows | `#483737` | — | Dark brown-charcoal, not harsh `#000000` |
| Rose Hairpin | `#800000` | `#550000` (inner spiral) | Framed by `#225500` leaves |
| Winter Coat | `#a40000` / `#880000` | `#780000` / `#4d0000` | Deep cozy crimson, 5 dark-red buttons |
| Collar & Cuffs | `#280b0b` | — | Compact collar, thin wrist bands |
| Skirt (unpleated) | `#483e37` | Darker olive-brown | Clean A-line trapezoid |
| Tights / Leggings | `#6c5d53` | Subtle hem shadow | Warm muted taupe-brown |
| Shoes / Flats | `#333333` | Dark charcoal | Low rounded profile |
| Paper Cutout Border (SVG) | `#f9f9f9` | — | In-game 2.5D sprites only |

---

## 5. Audit of Other Existing CGs (Known Off-Model Drift)

Use `cg_unua_desk_chloe.png` — **not** the files below — as the model sheet when creating new Chloe assets:

| File | Matches Canonical Design | Off-Model Drift to Avoid Copying |
| :--- | :--- | :--- |
| [cg_chloe_bus_stop.png](../../games/paper-expressions/public/assets/cgs/cg_chloe_bus_stop.png) *(and [Concept Art copy](../../Concept%20Art/Environments/cg_chloe_bus_stop.png))* | **Updated to match canonical design:** rose on viewer's left, soft hair with three wavy forehead bangs, half-lidded sleepy eyes, flared buttoned crimson coat, unpleated olive skirt, mitten hands, and low dark charcoal-black shoes. | None (reworked rainy bus stop CG now matches `cg_unua_desk_chloe.png`). |
| [cg_chloe_stair_fall_robot.png](../../Concept%20Art/Environments/cg_chloe_stair_fall_robot.png) | **Updated to match canonical design:** properly scaled against a full-sized concrete stairwell, slender build, downward head pitch with forward-draping soft hair, rose on viewer's left, intact arms/mitten hands, flared 5-button crimson coat, unpleated olive skirt, low dark charcoal-black shoes, and single cleanly detached foot with 3 minimal wires. | Next regeneration pass (pending image-gen quota): make the mood less bleak, lower the camera so the bottom ~30% is open landing floor for the dialogue box, light just the left side with clean white window daylight, and keep the right side darker with warm yellow light spilling from the hallway. |
| [cg_chloe_window_snow_owl.png](../../Concept%20Art/Environments/cg_chloe_window_snow_owl.png) | Warm palette, rose on viewer's left. | **Largest drift:** tight fitted jacket with slant pockets and thick rolled cuffs/oversized collar; **pleated** skirt; **5-finger anatomical hands**; exposed ear; generic helmet-like bob losing her soft three-wave bangs and gentle tapered ends; bright wide-open oval eyes. |

---

## 6. Quick Do / Don't Checklist

* **DO** keep her ~2.3–2.5 heads tall with a **slender, slightly thin build** (not wide/chunky), simplified mitten hands, and no nose.
* **DO** default to half-lidded sleepy eyes, relaxed brows, and a tiny soft smile.
* **DO** give her **soft, smooth hair** with **three soft wavy bangs** on her forehead, covered ears, and gently tapered curved chin-length ends (avoiding prompt words like "generic bob" or "shaggy/spiky").
* **DO** place the dark-crimson rose with small green leaves on **her right temple (viewer's left)**.
* **DO** draw a flared A-line crimson coat with scalloped split hem, 5 small center buttons, compact dark collar, thin cuffs, and **no pockets**.
* **DO** pair an **unpleated** olive-brown A-line skirt with taupe tights and **low rounded charcoal shoes**.
* **DON'T** turn her hair into a generic blunt/helmet bob **or** messy, shaggy, spiky strands.
* **DON'T** flip the rose to viewer's right in front/3/4 views.
* **DON'T** add coat pockets, bulky rolled cuffs, skirt pleats, 5-finger realistic hands, exposed ears, or tall brown boots.
* **DON'T** add visible robotic antennae/hardware to Chloe's undamaged default look.
