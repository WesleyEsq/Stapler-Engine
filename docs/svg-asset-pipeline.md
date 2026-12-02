# SVG Asset Pipeline — Human-First, Mannequin, and Puppet Workflow

Related: [architecture.md](./architecture.md)

## 1. Why v1 Was Replaced

The first version of this pipeline assumed an LLM could author full character SVGs from scratch in raw XML as long as it checked a 4-panel PNG preview. That broke down in practice:

1. Freehand SVG character design fails in LLMs: generating organic Bezier hair, clothing silhouettes, and balanced proportions from zero produces stiff or drifting shapes.
2. Hand-authored Inkscape SVGs deceive raw XML readers: real Inkscape files (Chloe.svg, unua.svg) contain flat path lists, transform="matrix(...)" skews, and Inkscape path effects where raw XML attributes do not match visual (x, y) coordinates.
3. Bezier-edited animation frames break consistency: rewriting path data per walk frame distorts limbs and silhouettes.
4. Verbose coordinate rules dilute AI focus: long anatomical coordinate tables hurt compliance instead of helping.

## 2. Division of Responsibilities

Main cast:
- Base art: drawn by hand in Inkscape by the developer.
- AI pipeline: inspects true visual bounds (svg:inspect), rigs into semantic groups without shifting pixels (svg:rig), applies light polish and a snug #f9f9f9 white border (svg:border), and builds puppet animations or expressions (svg:pose, svg:workbook, svg:compile-sheet).

Generic / background NPCs and simple 2D props:
- Base art: AI starting from tools/svg/templates/base_npc.svg.
- AI pipeline: clones base_npc.svg (svg:npc), customizes palettes and simple geometric hair/clothing layers on top of the pre-rigged figure, adds the border, and previews. Never draws a body from scratch.

Art direction and checkpoints:
- Owned by the developer.
- The AI pipeline pauses and shows preview PNGs after (1) base rig/polish or NPC decoration, and (2) animation/expression sheet generation before updating game.manifest.json.

## 3. Pipeline Overview and CLI Toolkit (tools/svg/)

```text
Hand-drawn Inkscape SVG (e.g. Chloe.svg)        tools/svg/templates/base_npc.svg
                 │                                              │
                 ▼                                              ▼
      1. svg:inspect (true 0..100                   1. svg:npc (clone pre-rigged
         coords + annotated ID map)                    mannequin & decorate gear)
                 │                                              │
                 ▼                                              │
      2. svg:rig (group existing IDs                            │
         into head/face/torso/arms/legs)                        │
                 └──────────────────────┬───────────────────────┘
                                        ▼
                       3. svg:border + svg:preview
                                        │
                                        ▼
                    ★ DEVELOPER CHECKPOINT 1 (Approve base) ★
                                        │
                                        ▼
                 4. svg:pose / svg:workbook ──▶ svg:compile-sheet / svg:pack
                                        │
                                        ▼
                    ★ DEVELOPER CHECKPOINT 2 (Approve anim) ★
                                        │
                                        ▼
                   5. svg:bake-png (optional PNG rasterization for Godot/portable builds)
```

### 3.1 svg_inspect.py (npm run svg:inspect -- <input.svg>)
- Runs inkscape --query-all combined with XML parsing so matrix transforms and Inkscape path effects resolve into true visual 0..100 viewBox coordinates.
- Prints a z-ordered element table (id, tag, group/label, fill, x range, y range, center, warnings) and renders .cache/svg-previews/<stem>_inspect.png with callouts.

### 3.2 svg_rig.py (npm run svg:rig -- <input.svg> --map <rig.json> --out <rigged.svg>)
- Reorganizes flat Inkscape elements by ID into standard semantic groups (cutout_border, hair_back, arm_back, leg_left, leg_right, torso, head, face, hair_front, arm_front, props) without rewriting path coordinates.
- Flattens wrapper layer transforms safely if needed, upgrades any hand-drawn #f9f9f9 backing path to id="cutout_border", and removes dead or unreferenced elements listed in drop.

### 3.3 svg_border.py (npm run svg:border -- <input.svg>)
- Idempotently generates a smooth #f9f9f9 sticker cutout (id="cutout_border") via Inkscape rasterization, ImageMagick circular morphological dilation/closing, and Potrace cubic Bezier tracing, trimmed flat at --floor-clip 97.0.
- Auto-detects and replaces legacy hand-drawn #f9f9f9 backdrop paths when --replace-backdrop is enabled (or when id="cutout_border" is already present).

### 3.4 svg_pose.py (npm run svg:pose -- <rigged.svg> ...)
- Generates animation frames or expression variants by applying clean SVG transforms (translate, rotate around joint pivots, scale, visibility toggles) to rigged groups rather than mutating Bezier curves.
- Automatically runs generate_cutout_border on every generated frame and can pack straight into a spritesheet (--pack <sheet.svg>) and render its diagnostic preview.

### 3.5 svg_workbook.py and svg_compile_sheet.py (npm run svg:workbook, npm run svg:compile-sheet)
- npm run svg:workbook -- <rigged.svg> --out <assets-src/sprites/..._workbook.svg> builds a side-by-side Inkscape workbook (600x100 for 6 frames or 400x100 for 4 frames) with editable frame layers (frame_0..frame_N), a locked auto-stripped stapler_guides layer (y = 96 baseline), stripped borders, and kinematic limb poses (or --blank-legs for manual sculpting).
- npm run svg:compile-sheet -- <assets-src/sprites/<char>_sheet.json> extracts the frames, strips stapler_guides, generates snug #f9f9f9 cutout_border paths per frame, packs animations into public/assets/sprites/, prints a JSON snippet for game.manifest.json, renders svg:preview --sheet, and exports a 3-up animated .gif preview.

### 3.6 svg_npc.py and templates/base_npc.svg (npm run svg:npc -- <out.svg>)
- tools/svg/templates/base_npc.svg is a pre-rigged 100x100 lineless geometric mannequin aligned to the Chloe.svg / unua.svg baseline (y = 96 boots, head, face, torso, arm_back, arm_front, leg_left, leg_right, hair_back, hair_front, props).
- svg_npc.py initializes a new NPC SVG from base_npc.svg with palette overrides (--skin, --hair, --coat, --bottoms, --boots) ready for geometric clothing and hair decoration.

### 3.7 svg_preview.py and svg_pack.py
- svg_preview.py renders the 4-panel diagnostic sheet (Grid and Guides, Scale and Style vs Anchor, alphaTest=0.5 Shadow Silhouette, and Snow / Light-Surface Contrast Check) plus engine-contract lint checks. Default style anchor prioritizes chloe.svg / games/paper-expressions/assets-src/concept-art/Chloe.svg (falling back to unua.svg and base_npc.svg, or selectable via --ref).
- svg_pack.py packs individual 100x100 frames into a scoped multi-frame SVG spritesheet and outputs a JSON SpriteAnimationSpec snippet ready for game.manifest.json.

### 3.8 svg_bake_png.py (npm run svg:bake-png -- <game-dir>)
- Reads <game-dir>/game.manifest.json and rasterizes all declared .svg sprite sheets (at renderWidth x renderHeight) and .svg portraits (aspect-preserving at --portrait-height, default 960) into deterministic .png files under <game-dir>/baked-png (or --out-dir).
- Supports --dry-run to preview planned exports without invoking Inkscape. Baked PNGs can be referenced via SpriteAnimationSpec.pngUrl or consumed directly by external engines such as Godot 4.

## 4. Skill Rules (.agents/skills/stapler-svg/SKILL.md)

To keep AI-assisted SVG work reliable, the stapler-svg skill stays focused on operational workflow rather than coordinate memorization:
1. Hard scope boundary: never draw main characters from scratch; use svg:npc (base_npc.svg) for generic NPCs.
2. Tool-first editing: always run svg:inspect before touching Inkscape XML, svg:rig to group parts, and svg:pose or svg:workbook to animate via group pivots.
3. Human checkpoints: stop and show preview PNGs to the developer after base setup/polish and after animation generation before updating game.manifest.json.
