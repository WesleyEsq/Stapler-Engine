# Paper expressions — Art Style Guide

Date: 2026-12-01
Related docs:
- [game-design.md](./game-design.md)
- [chloe-character-design.md](./chloe-character-design.md)
- [unua-character-design.md](./unua-character-design.md)
- [ada-character-design.md](./ada-character-design.md)

## Overview: Two Visual Tiers

Paper expressions uses two coordinated art tiers:

1. In-world 3D sprites (locked):
   Lineless Inkscape SVG cutouts (100x100 viewBox) with a solid #f9f9f9 white border standing inside 3D Tiled rooms. The white-bordered sprites are staying no matter what.

2. CGs, turnarounds, and illustrated art (parent aesthetic):
   Heavily Ligne Claire with an indie 2D animation twist. Not anime. Think clean European Ligne Claire linework mixed with shows/games like Hilda, Over the Garden Wall, and Professor Layton interiors, set in a cold, quiet Central American city.

Visual benchmarks:
- Turnarounds: [chloe_reference.jpeg](../assets-src/concept-art/chloe_reference.jpeg), [unua_reference.jpeg](../assets-src/concept-art/unua_reference.jpeg), [Ada_Reference.jpg](../assets-src/concept-art/Ada_Reference.jpg)
- CGs: [cg_chloe_bus_stop.png](../assets-src/concept-art/environments/cg_chloe_bus_stop.png), [cg_chloe_stair_fall_robot.png](../assets-src/concept-art/environments/cg_chloe_stair_fall_robot.png), [cg_unua_desk_chloe.png](../assets-src/concept-art/portraits/cg_unua_desk_chloe.png)
- Environments: [nueva_plaza_cultura.jpg](../assets-src/concept-art/environments/nueva_plaza_cultura.jpg), [plaza_night.jpeg](../assets-src/concept-art/environments/plaza_night.jpeg)

## Character Rules (CGs and Turnarounds)

Proportions:
- Around 3.5 to 4 heads tall.
- Visible neck, slender shoulders, clear waist/hip line, and natural cartoon posture.
- Clean, simplified 5-finger cartoon hands with soft rounded fingers. No knuckles, tendons, or fingernails.

Faces and black eyes:
All main characters have black eyes. Do not draw colored irises or anime eye highlights.
- Default, calm, soft, or surprised expressions: solid black/dark-charcoal vertical oval eyes. Subtle eyelid lines can sit above or below them for sleepy looks (like doorway Chloe in cg_unua_desk_chloe.png).
- Side-eye, smug, sleepy-bored, glaring, or pouting expressions: minimal white sclera with a solid black iris and a flat upper eyelid cut (see Ada_Reference.jpg and unua_reference.jpeg).
- Happy laughs: simple curved closed-eye arcs.
- Noses: always include a tiny dot, tick, or minimal angle nose in CGs and turnarounds so 3/4 views and head tilts read clearly. Never shade it like a realistic nose.
- Eyebrows and mouths: clean single dark-ink strokes.

Lines and shading:
- Crisp dark charcoal/warm-black ink outlines (#1a181b family), uniform to lightly tapered. Keep interior fold/seam lines minimal.
- Scale line weight gently with distance (slightly bolder in foreground, thinner on background figures).
- Cap character shading at flat local color plus one hard cel shadow pass. No airbrushing, no soft gradients on skin/hair, no glossy highlights.
- Keep hair as soft, sculpted masses rather than lots of individual spiky strands.

## Environments, Lighting, and Framing

- Backgrounds use the same clean dark-ink Ligne Claire contour language as the characters: inked concrete seams, cracks, stairs, railings, window frames, and furniture edges.
- Let scene lighting carry the mood instead of adding extra detail to the characters. Cold overcast blues and grays outside, amber pools from night streetlamps, or a single warm interior light (desk lamp cone, warm doorway) cutting through dark rooms.
- Dialogue-box safe zone: the in-game dialogue box covers roughly the bottom 25% to 30% of a 16:9 CG. Keep faces, hands, and important story props (like Chloe's detached boot) above the bottom third, leaving open ground or floor below.

## Keeping Sprites and CGs Connected

Because exploration uses white-bordered SVG cutouts while CGs use Ligne Claire illustrations, keep these anchors identical across both:
- Same color palettes (adjusted only for room lighting).
- Solid black default eyes.
- Unmistakable silhouette hooks:
  - Chloe: copper-orange bob, square dark-red flower antenna on her right temple, red buttoned coat, olive skirt.
  - Unua: vivid red bob, chunky triangle + rod antennas, gray open jacket with flat crimson chest circle, dark turtleneck and skirt, bare legs and short socks.
  - Ada: green knit beanie, wavy brown hair, round glasses, neck headphones, olive jacket over cream sweater, tan satchel, dark ribbed pants.

Existing early SVG dialogue portraits in public/assets/portraits/ can later move to bust/waist-up cuts matching the turnaround sheets so dialogue overlays match the CGs cleanly.

## Quick Rules for External Artists

Do:
- Match the ~3.5-4 head proportions, dot noses, black eyes, and 5-finger cartoon hands of the three reference sheets.
- Keep shading flat with at most one hard cel shadow pass, letting scene lighting add richness.
- Keep key CG subjects above the bottom 30% dialogue safe zone.

Avoid:
- Anime proportions, colored irises, shiny eye highlights, spiky strand-heavy hair, or soft airbrushed shading.
- Dropping the #f9f9f9 white border from in-world 2.5D SVG sprites.
