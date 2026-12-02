# Character Design — Chloe Relay

Date: 2026-12-01
Related docs:
- [art-style-guide.md](./art-style-guide.md)
- [game-design.md](./game-design.md)
- [unua-character-design.md](./unua-character-design.md)
- [ada-character-design.md](./ada-character-design.md)

## Reference Files

CG and turnaround anchor:
- [chloe_reference.jpeg](../assets-src/concept-art/chloe_reference.jpeg) (front, 3/4, back, and 2 expression heads)
- [cg_chloe_bus_stop.png](../assets-src/concept-art/environments/cg_chloe_bus_stop.png)
- [cg_chloe_stair_fall_robot.png](../assets-src/concept-art/environments/cg_chloe_stair_fall_robot.png)
- [cg_unua_desk_chloe.png](../assets-src/concept-art/portraits/cg_unua_desk_chloe.png)

Locked 2.5D white-bordered sprite anchor:
- [Chloe.svg](../assets-src/concept-art/Chloe.svg)
- [chloe.svg](../public/assets/sprites/chloe.svg)
- [chloe_back.svg](../assets-src/sprites/chloe_back.svg)

## Who She Is

Chloe Relay is the protagonist of Paper expressions. She is an android built by Professor Unua to infiltrate everyday life in a cold, lightly snowy, underpopulated Central American country.

On the outside she looks warm and human, except her square flower hairpin is secretly an external antenna. Her robotics stay completely hidden until she falls down the stairs and her boot pops off, revealing a clean hollow cylindrical mechanical socket at her ankle (no messy cartoon wires).

She is sleepy, quiet, slightly distant, and tries hard to blend into normal high school life. Her default mood is calm and low-battery: soft expression and barely smiling. She cannot eat or drink, which makes hanging out with classmates like Ada awkward.

## Visual Details (CGs and Turnarounds)

Follows [art-style-guide.md](./art-style-guide.md) (heavily Ligne Claire with an indie 2D animation twist, not anime).

Proportions and hands:
- Around 3.8 heads tall with a slender, slightly thin high school frame.
- Visible slim neck, narrow shoulders, gentle A-line coat/skirt shape, and straight legs.
- Relaxed, quiet posture.
- Simplified 5-finger cartoon hands with soft rounded fingers. (Her tiny 100x100 SVG sprite keeps its simplified mitten hands.)

Face and eyes:
- Warm muted peach-beige skin (#e8c3ac / #deaa87 family) with a single cel shadow under the chin.
- Black vertical oval eyes (#1c1a1d to #2b2424) with no highlights or colored irises.
- For sleepy or relaxed expressions, add soft upper and subtle lower eyelid lines (like doorway Chloe in cg_unua_desk_chloe.png).
- Tiny dot or tick nose (always present in CGs and turnarounds).
- Thin, relaxed dark brows and a small understated line mouth.

Hair and square flower antenna:
- Warm copper-orange hair (#c87137 family) with a deeper copper cel shadow at the back/underside. Soft, cohesive sculpted mass with minimal interior lines.
- Short inward-curling bob that covers her ears and curves neatly around her cheeks and jaw.
- Three soft rounded bangs across her forehead.
- Square flower antenna: dark crimson square (#800000 with a tilted #550000 inner square) backed by a small dark olive-green square leaf (#225500). Never a round spiral rose.
- Placement: always pinned on Chloe's right temple (viewer's left in front and 3/4 views; viewer's right in back view). Note: the far-left front view in chloe_reference.jpeg accidentally leaves it off, so make sure to include it in front views too.

Outfit and footwear:
- Flared A-line crimson winter coat (#8c1a1a / #a40000 family) with a gently split/scalloped front bottom hem, no pockets, and 4 to 5 small dark buttons down the center.
- Compact dark charcoal-brown / matte black folded collar and matching banded wrist cuffs.
- Plain, unpleated A-line dark olive-brown skirt (#4f463f / #483e37 family).
- Muted warm taupe-brown opaque tights (#6c5d53 family).
- Clean low dark-charcoal winter ankle boots (#363638 family) with a simple straight cuff rim in CGs and turnarounds. (Her Tier 1 SVG sprite keeps its simplified low dark wedge shoes.)

## Color Palette

- Hair: #c87137 (deeper warm copper shadow)
- Skin: #e8c3ac / #deaa87
- Eyes, brows, ink lines: #1c1a1d / #2b2424
- Square flower antenna: #800000 outer, #550000 inner, #225500 leaf
- Coat: #8c1a1a / #a40000 (shadow #641010)
- Collar and cuffs: #33201e to #1c1a1d
- Skirt: #4f463f / #483e37
- Tights: #6c5d53
- Boots / shoes: #363638 / #333333
- Sprite cutout border (SVG only): #f9f9f9

## CG Status

- cg_chloe_bus_stop.png: updated and synced to public/assets/cgs/.
- cg_chloe_stair_fall_robot.png: updated in assets-src/concept-art/environments/ with the clean hollow ankle socket and ~35% lower safe zone.
- cg_unua_desk_chloe.png: updated and synced to public/assets/cgs/.
- Window snow-owl sequence (owl_01_peek -> owl_02_approach -> owl_03_gone): to be composited with tools/cg/ in this same Ligne Claire style.

## Things to Remember

Keep:
- ~3.8 head Ligne Claire proportions, dot nose, black eyes, and 5-finger cartoon hands.
- Square geometric flower antenna on her right temple (viewer's left) in every front and 3/4 view.
- Inward-curling bob with 3 rounded bangs, pocketless buttoned crimson coat, unpleated olive skirt, and low charcoal ankle boots.
- Clean hollow cylindrical socket joint when her boot comes off on the stairs.
- White #f9f9f9 border on her in-world 2.5D SVG sprite.

Avoid:
- Round spiral roses, missing front-view hairpin, coat pockets, skirt pleats, messy dangling wires on the stair fall, or anime eye shine and spiky hair.
