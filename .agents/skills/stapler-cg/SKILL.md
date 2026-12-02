---
name: stapler-cg
description: Build pixel-locked multi-beat visual-novel CG sequences using tools/cg/ (solid-backdrop matte cutout extraction and declarative *.cg.json layered compositing) instead of all-in-one AI image generation.
---

# Stapler Engine — Layered CG Compositing Skill

Use this skill whenever a visual-novel CG sequence has **multiple beats on a shared background** (e.g., a bird/NPC entering or leaving, expression swaps, props appearing) where all-in-one AI image generation would cause background/linework drift.

## 1. Core Rules

1. **Check the character model sheet first:** For Chloe, always read `games/paper-expressions/docs/chloe-character-design.md` and anchor to `games/paper-expressions/assets-src/concept-art/portraits/cg_unua_desk_chloe.png`.
2. **Separate plates from subjects:** Author or generate empty background plates (no characters/moving props) separately from isolated character/prop layers on a **pure neon magenta (`#FF00FF`)** solid backdrop (zero magenta exists on Chloe or snowy wildlife).
3. **Never ship raw chroma plates:** Extract transparent PNGs with `cg:cutout`, inspect the halo-check preview, and compose final `1376 × 768` PNGs via a declarative `*.cg.json` recipe.
4. **Respect the bottom ~30% dialogue-box safe zone:** Keep faces, hands, and story focal points above `y ≈ 70%` and verify on the generated contact sheet.

## 2. CLI Commands (`tools/cg/`)

```bash
# 1. Extract a transparent RGBA cutout from a solid/magenta chroma plate
npm run cg:cutout -- <raw_subject.png> \
  --out <cutouts/subject.png> \
  --preview .cache/cg-previews/<subject>_cutout.png

# 2. Compose all beats from a declarative *.cg.json recipe + contact sheet
npm run cg:compose -- <sequence.cg.json>

# 3. Validate recipe paths without writing PNGs
npm run cg:compose -- <sequence.cg.json> --dry-run
```

## 3. Declarative Recipe (`*.cg.json`)

Store sequence sources under `games/<game>/assets-src/cgs/<sequence>/`:
- `width` / `height` (default `1376` × `768`)
- `outDir` (and optional `extraOutDirs`) + `previewOut` (contact sheet with dashed 30% safe-zone line)
- `beats[]`: each beat has `id` and ordered `layers[]` supporting:
  - `src` (relative to recipe), `fit` (`cover` | `contain` | `stretch`) for backgrounds
  - `x`, `y` (normalized `0..1` or pixels), `anchor` (`[0.5, 1.0]` default), `heightFrac` or `scale`, `flipX`, `rotate`, `crop`
  - `opacity`, `brightness`, `tint: ["#RRGGBB", strength]` (subtle lighting match)
  - `contactShadow: { offsetX, offsetY, rx, ry, opacity, blur, color }` (grounds cutouts on sills/floors)

## 4. Visual Checkpoints

1. Inspect `--preview` after `cg:cutout` (checkerboard + dark slate) to verify zero chroma fringe/halos and intact fine details (rose leaves, outlines, white feathers).
2. Inspect the `cg:compose` contact sheet to confirm scale, perspective match, lighting integration, pixel-locked backgrounds across beats, and the bottom 30% dialogue-box safe zone.
