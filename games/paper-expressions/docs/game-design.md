# Paper expressions — Game Design Overview

Related docs:
- [art-style-guide.md](./art-style-guide.md)
- [chloe-character-design.md](./chloe-character-design.md)
- [unua-character-design.md](./unua-character-design.md)
- [ada-character-design.md](./ada-character-design.md)
- [architecture.md](../../../docs/architecture.md)
- [svg-asset-pipeline.md](../../../docs/svg-asset-pipeline.md)

## Premise and Setting

Paper expressions is a short (~15 minute) 2.5D point-and-click and visual novel prologue set in a tropical nation after global cooling brought cold weather and light snow to the tropics, along with a sharp decline in the human population.

The story follows a day in the life of Chloe Relay, a sleepy android heading from her apartment to her high school computer science class. Early on, she falls down the stairs and reveals to the player that she is a robot. From there she tries to get through her chilly school day without blowing her cover, attends class, and goes home to the professor who built her.

Chloe is part of a state-backed program to repopulate the cold, underpopulated country with androids who can blend into everyday society.

## Target Environments and Prologue Goals

The prologue moves through a compact day cycle across 6 rooms, plus illustrated visual novel intro and outro scenes:

- High-floor apartment hallway (apt_hallway_high)
- Lower-floor apartment hallway (apt_hallway_low)
- Front road (front_road) — cold street with light snow patches
- High school campus (campus) — chilly outdoor grounds with light snow
- Classroom (classroom)
- Apartment interior (apt_interior)

Design goals for the vertical slice:
- Move between every room via walk-over zones, door interactions, and dialogue transitions.
- Show multi-NPC dialogue, portrait expression swaps, and conditional story flags.
- Run a complete day cycle and test Stapler Engine's declarative JSON, Tiled, and SVG setup.

## Visual Direction and Workflow

The game uses two art tiers that share the same palettes, silhouettes, and black eyes (full rules in [art-style-guide.md](./art-style-guide.md)):

1. In-world 3D room sprites (locked):
   Lineless, flat-shaded Inkscape SVGs inside a crisp #f9f9f9 white paper-cutout border (100x100 viewBox, feet grounded near y = 96). These white-bordered sprites stay permanent for exploration.

2. CGs, turnarounds, and storytelling art:
   Heavily Ligne Claire with an indie 2D animation twist (not anime). Around 3.5 to 4 heads tall, crisp dark ink outlines, minimal dot noses, black eyes, simplified 5-finger hands, flat color fills with a single hard cel shadow, and moody wintry/brutalist lighting.

How assets are made:
- Main character sprites are drawn by hand in Inkscape, then rigged, bordered, and animated with tools/svg/ using developer review checkpoints.
- Background NPCs start from the pre-rigged mannequin (tools/svg/templates/base_npc.svg) decorated with winter clothes and palettes.
- Illustrated CGs and external artist work follow art-style-guide.md and each character's turnaround sheet.

## Cast

### Chloe Relay (Main Character)
A warm-toned, sleepy android trying to pass as an ordinary high school student. Her only outward tell is the square flower hairpin on her head, which is actually a disguised antenna. Her robotics stay hidden until her stair fall pops her boot off and exposes a clean hollow cylindrical joint at her ankle.

She is quiet, slightly distant, and usually has a soft, barely-smiling expression. Because she cannot eat or drink (even hot drinks in cold weather), normal social moments like school lunch are awkward for her.

References:
- Sprite: [chloe.svg](../public/assets/sprites/chloe.svg)
- Turnaround: [chloe_reference.jpeg](../assets-src/concept-art/chloe_reference.jpeg)
- Full sheet: [chloe-character-design.md](./chloe-character-design.md)

### Professor Unua
Named after "first" in Esperanto. She is a state-funded mechatronics engineer, Chloe's creator, and an earlier-generation android prototype herself (loosely inspired by Adachi Rei).

She is roughly the same small height as Chloe (2.10 vs 2.05 worldHeight), but carries herself as a focused young adult. Because she is an android who works indoors, her atire is composed of an open waist-length gray field-tech jacket (dark collar, dark cuffs, angled pockets, flat crimson circle on the left chest), a fitted dark turtleneck, a dark skirt, short taupe socks, and dark lace-up shoes. Her clothes hide her seams, while two clunky asymmetric antennas stick out of her vivid red hair—something she dislikes, and the reason she disguised Chloe's antenna as a flower.

References:
- Sprite: [unua.svg](../public/assets/sprites/unua.svg)
- Turnaround: [unua_reference.jpeg](../assets-src/concept-art/unua_reference.jpeg)
- Full sheet: [unua-character-design.md](./unua-character-design.md)

### Ada Nudos

A human high school classmate and kind-of friend of Chloe. She talks to Chloe, goes to lunch with her, and pairs up on a group project, though they don't know each other very well.

Ada is basically just a normal teenage girl, meant to contrast with the robots. She likes bird watching, baking, listening to music, drawing, the color green, and Chloe. She wears a forest-green knit beanie over wavy brown hair, round glasses, headphones around her neck, an open olive jacket over a cream ribbed sweater, a tan crossbody satchel, dark ribbed pants, and brown lace-up boots.

References:
- Turnaround: [Ada_Reference.jpg](../assets-src/concept-art/Ada_Reference.jpg)
- Full sheet: [ada-character-design.md](./ada-character-design.md)

### Professor Turrialba
Chloe's high school computer science and programming teacher. An older guy with a beard who assigns tons of work.
