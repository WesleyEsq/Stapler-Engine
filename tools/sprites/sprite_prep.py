#!/usr/bin/env python3
"""
sprite_prep.py — Reusable pixel-art sprite-sheet preparation tool for Stapler Engine.

Re-frames padded sprite sheets (e.g. 100x100 RPG packs with wide attack swings and
deep transparent margins) into clean, pivot-centered, foot-grounded PNGs suitable for
@stapler/engine's PaperSprite (with pixelArt: true) and Godot 4.

Key guarantees:
  - Preserves each character's horizontal pivot (x = srcCellWidth // 2) so PaperSprite's
    left/right flip never shifts the character sideways.
  - Scans the union bounding box across ALL frames in the sheet so wide attack arcs and
    VFX are never clipped.
  - Anchors the idle foot baseline consistently near the bottom of each cell and computes
    the exact recommended `groundOffset` if low VFX extend below the feet.
  - Verifies declared animation clip rows & frame counts against actual non-empty cells.

Supports declarative recipe mode (--recipe path/to/sprites.recipe.json) and direct CLI mode.
Requires Pillow (`PIL`).
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
from pathlib import Path
from typing import Any

from PIL import Image


def slugify_stem(path: Path) -> str:
    stem = path.stem.strip().lower()
    slug = re.sub(r"[^a-z0-9]+", "_", stem).strip("_")
    return slug or "sprite"


def format_size(num_bytes: int) -> str:
    if num_bytes >= 1024 * 1024:
        return f"{num_bytes / (1024 * 1024):.2f} MB"
    return f"{num_bytes / 1024:.1f} KB"


def round_up_even(value: int) -> int:
    return value + (value % 2)


def analyze_sheet(
    img: Image.Image,
    src_cell_w: int,
    src_cell_h: int,
    feet_row: int = 0,
) -> dict[str, Any]:
    if img.width % src_cell_w != 0 or img.height % src_cell_h != 0:
        raise ValueError(
            f"Image size {img.width}x{img.height} is not evenly divisible by "
            f"srcCell {src_cell_w}x{src_cell_h}."
        )

    cols = img.width // src_cell_w
    rows = img.height // src_cell_h

    u_minx, u_miny = src_cell_w, src_cell_h
    u_maxx, u_maxy = 0, 0
    feet_y = 0
    row_frames: list[int] = [0] * rows

    for r in range(rows):
        for c in range(cols):
            cell = img.crop(
                (c * src_cell_w, r * src_cell_h, (c + 1) * src_cell_w, (r + 1) * src_cell_h)
            )
            bb = cell.getbbox()
            if bb is None:
                continue
            row_frames[r] = c + 1
            u_minx = min(u_minx, bb[0])
            u_miny = min(u_miny, bb[1])
            u_maxx = max(u_maxx, bb[2])
            u_maxy = max(u_maxy, bb[3])
            if r == feet_row:
                feet_y = max(feet_y, bb[3])

    if u_maxx <= u_minx or u_maxy <= u_miny:
        raise ValueError("Sprite sheet contains no visible pixels.")
    if feet_y == 0:
        feet_y = u_maxy

    return {
        "cols": cols,
        "rows": rows,
        "union_bbox": (u_minx, u_miny, u_maxx, u_maxy),
        "feet_y": feet_y,
        "row_frames": row_frames,
    }


def extract_subcell_padded(
    cell: Image.Image,
    crop_x0: int,
    crop_y0: int,
    out_w: int,
    out_h: int,
) -> Image.Image:
    """Crops (crop_x0, crop_y0, crop_x0 + out_w, crop_y0 + out_h) safely with transparent padding."""
    canvas = Image.new("RGBA", (out_w, out_h), (0, 0, 0, 0))
    src_x0 = max(0, crop_x0)
    src_y0 = max(0, crop_y0)
    src_x1 = min(cell.width, crop_x0 + out_w)
    src_y1 = min(cell.height, crop_y0 + out_h)
    if src_x1 > src_x0 and src_y1 > src_y0:
        region = cell.crop((src_x0, src_y0, src_x1, src_y1))
        canvas.paste(region, (src_x0 - crop_x0, src_y0 - crop_y0))
    return canvas


def prep_sheet(
    *,
    sprite_id: str,
    src: Path,
    out_path: Path,
    src_cell_w: int,
    src_cell_h: int,
    pad_x: int,
    pad_top: int,
    pad_bottom: int,
    feet_row: int,
    out_cell_w_override: int | None,
    out_cell_h_override: int | None,
    world_height: float | None,
    pixels_per_unit: float | None,
    animations: dict[str, dict[str, Any]] | None,
    dry_run: bool,
) -> dict[str, Any]:
    if not src.is_file():
        raise FileNotFoundError(f"Source sprite sheet not found: {src}")

    img = Image.open(src).convert("RGBA")
    stats = analyze_sheet(img, src_cell_w, src_cell_h, feet_row=feet_row)
    cols = stats["cols"]
    rows = stats["rows"]
    u_minx, u_miny, u_maxx, u_maxy = stats["union_bbox"]
    feet_y = stats["feet_y"]
    row_frames = stats["row_frames"]

    # Validate declared animation clips against detected non-empty frame counts
    if animations:
        for clip_name, clip in animations.items():
            row_idx = int(clip["row"])
            declared_frames = int(clip["frames"])
            if row_idx < 0 or row_idx >= rows:
                raise ValueError(
                    f"{sprite_id}: animation {clip_name!r} references row {row_idx}, "
                    f"but sheet only has {rows} rows."
                )
            detected = row_frames[row_idx]
            if declared_frames > detected:
                raise ValueError(
                    f"{sprite_id}: animation {clip_name!r} declares {declared_frames} frames "
                    f"on row {row_idx}, but only {detected} non-empty frames exist."
                )

    pivot_x = src_cell_w // 2
    min_half_w = max(pivot_x - u_minx, u_maxx - pivot_x) + pad_x
    auto_cell_w = round_up_even(max(2, min_half_w * 2))

    below_feet = max(0, u_maxy - feet_y)
    bottom_margin = max(pad_bottom, below_feet)
    top_needed = (feet_y - u_miny) + pad_top
    auto_cell_h = round_up_even(max(2, top_needed + bottom_margin))

    out_cell_w = out_cell_w_override if out_cell_w_override is not None else auto_cell_w
    out_cell_h = out_cell_h_override if out_cell_h_override is not None else auto_cell_h

    if out_cell_w < auto_cell_w:
        raise ValueError(
            f"{sprite_id}: outCellWidth={out_cell_w} would clip content (minimum needed: {auto_cell_w})."
        )
    if out_cell_h < auto_cell_h:
        raise ValueError(
            f"{sprite_id}: outCellHeight={out_cell_h} would clip content (minimum needed: {auto_cell_h})."
        )

    crop_x0 = pivot_x - (out_cell_w // 2)
    crop_y1 = feet_y + bottom_margin
    crop_y0 = crop_y1 - out_cell_h

    out_w = out_cell_w * cols
    out_h = out_cell_h * rows
    resolved_world_height = (
        world_height
        if world_height is not None
        else round(out_cell_h / pixels_per_unit, 4)
        if pixels_per_unit is not None and pixels_per_unit > 0
        else 1.6
    )
    ground_offset = round((bottom_margin / out_cell_h) * resolved_world_height, 4)

    if not dry_run:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_img = Image.new("RGBA", (out_w, out_h), (0, 0, 0, 0))
        for r in range(rows):
            for c in range(cols):
                if c >= row_frames[r]:
                    continue
                cell = img.crop(
                    (c * src_cell_w, r * src_cell_h, (c + 1) * src_cell_w, (r + 1) * src_cell_h)
                )
                reframed = extract_subcell_padded(cell, crop_x0, crop_y0, out_cell_w, out_cell_h)
                out_img.paste(reframed, (c * out_cell_w, r * out_cell_h))
        out_img.save(out_path, format="PNG", optimize=True)

    return {
        "id": sprite_id,
        "mode": "sheet",
        "src_size": (img.width, img.height),
        "out_size": (out_w, out_h),
        "cell_size": (out_cell_w, out_cell_h),
        "columns": cols,
        "rows": rows,
        "row_frames": row_frames,
        "bottom_margin_px": bottom_margin,
        "ground_offset": ground_offset,
        "world_height": resolved_world_height,
        "out_bytes": out_path.stat().st_size if (not dry_run and out_path.is_file()) else 0,
        "animations": animations,
    }


def prep_trim(
    *,
    sprite_id: str,
    src: Path,
    out_path: Path,
    pad: int,
    world_height: float | None,
    pixels_per_unit: float | None,
    dry_run: bool,
) -> dict[str, Any]:
    if not src.is_file():
        raise FileNotFoundError(f"Source sprite not found: {src}")

    img = Image.open(src).convert("RGBA")
    bb = img.getbbox()
    if bb is None:
        raise ValueError(f"Sprite {src} contains no visible pixels.")

    content = img.crop(bb)
    out_w = round_up_even(content.width + pad * 2)
    out_h = round_up_even(content.height + pad * 2)
    resolved_world_height = (
        world_height
        if world_height is not None
        else round(out_h / pixels_per_unit, 4)
        if pixels_per_unit is not None and pixels_per_unit > 0
        else 0.5
    )

    if not dry_run:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        canvas = Image.new("RGBA", (out_w, out_h), (0, 0, 0, 0))
        ox = (out_w - content.width) // 2
        oy = (out_h - content.height) // 2
        canvas.paste(content, (ox, oy))
        canvas.save(out_path, format="PNG", optimize=True)

    return {
        "id": sprite_id,
        "mode": "trim",
        "src_size": (img.width, img.height),
        "out_size": (out_w, out_h),
        "cell_size": (out_w, out_h),
        "columns": 1,
        "rows": 1,
        "row_frames": [1],
        "bottom_margin_px": pad,
        "ground_offset": 0.0,
        "world_height": resolved_world_height,
        "out_bytes": out_path.stat().st_size if (not dry_run and out_path.is_file()) else 0,
        "animations": None,
    }


def run_recipe(recipe_path: Path, *, dry_run: bool) -> int:
    recipe = json.loads(recipe_path.read_text(encoding="utf-8"))
    base_dir = recipe_path.parent

    source_root = (base_dir / recipe.get("sourceDir", ".")).resolve()
    out_dir = (base_dir / recipe["outDir"]).resolve()
    public_prefix = recipe.get("publicUrlPrefix", "/assets/sprites").rstrip("/")

    default_cell_w = int(recipe.get("srcCellWidth", 100))
    default_cell_h = int(recipe.get("srcCellHeight", 100))
    default_pad_x = int(recipe.get("padX", 2))
    default_pad_top = int(recipe.get("padTop", 2))
    default_pad_bottom = int(recipe.get("padBottom", 0))
    default_pixels_per_unit = (
        float(recipe["pixelsPerUnit"]) if recipe.get("pixelsPerUnit") is not None else None
    )
    default_world_height = (
        float(recipe["defaultWorldHeight"])
        if recipe.get("defaultWorldHeight") is not None
        else None
    )

    sprites = recipe.get("sprites", [])
    if not sprites:
        print("Recipe contains no sprites to prepare.", file=sys.stderr)
        return 1

    print(f"Recipe : {recipe_path}")
    print(f"Output : {out_dir}")
    print(f"Sprites: {len(sprites)}")
    if default_pixels_per_unit is not None:
        print(f"Scale  : {default_pixels_per_unit:g} px / world unit (uniform texel density)")
    print()

    manifest_sprites: dict[str, dict[str, Any]] = {}
    total_bytes = 0

    for entry in sprites:
        sprite_id = str(entry["id"]).strip()
        mode = str(entry.get("mode", "sheet")).strip()
        src = (source_root / entry["source"]).resolve()
        out_path = out_dir / f"{sprite_id}.png"
        entry_world_height = (
            float(entry["worldHeight"])
            if entry.get("worldHeight") is not None
            else default_world_height
        )
        entry_ppu = (
            float(entry["pixelsPerUnit"])
            if entry.get("pixelsPerUnit") is not None
            else default_pixels_per_unit
        )

        if mode == "sheet":
            res = prep_sheet(
                sprite_id=sprite_id,
                src=src,
                out_path=out_path,
                src_cell_w=int(entry.get("srcCellWidth", default_cell_w)),
                src_cell_h=int(entry.get("srcCellHeight", default_cell_h)),
                pad_x=int(entry.get("padX", default_pad_x)),
                pad_top=int(entry.get("padTop", default_pad_top)),
                pad_bottom=int(entry.get("padBottom", default_pad_bottom)),
                feet_row=int(entry.get("feetRow", 0)),
                out_cell_w_override=entry.get("outCellWidth"),
                out_cell_h_override=entry.get("outCellHeight"),
                world_height=entry_world_height,
                pixels_per_unit=entry_ppu,
                animations=entry.get("animations"),
                dry_run=dry_run,
            )
        elif mode == "trim":
            res = prep_trim(
                sprite_id=sprite_id,
                src=src,
                out_path=out_path,
                pad=int(entry.get("pad", 1)),
                world_height=entry_world_height,
                pixels_per_unit=entry_ppu,
                dry_run=dry_run,
            )
        else:
            raise ValueError(f"Unsupported mode {mode!r} for sprite {sprite_id!r}")

        sw, sh = res["src_size"]
        ow, oh = res["out_size"]
        cw, ch = res["cell_size"]
        total_bytes += res["out_bytes"]

        spec: dict[str, Any] = {
            "id": sprite_id,
            "pngUrl": f"{public_prefix}/{sprite_id}.png",
            "renderWidth": ow,
            "renderHeight": oh,
            "worldHeight": res["world_height"],
            "pixelArt": True,
            "groundOffset": res["ground_offset"],
        }
        if res["columns"] > 1 or res["rows"] > 1:
            spec["columns"] = res["columns"]
            spec["rows"] = res["rows"]
        if res["animations"]:
            spec["animations"] = res["animations"]
        manifest_sprites[sprite_id] = spec

        tag = f"dry-run:{mode}" if dry_run else mode
        size_str = f"{format_size(res['out_bytes']):>7}" if not dry_run else "   n/a "
        print(
            f"  [{tag:<13}] {sprite_id + '.png':<25} {sw:4d}x{sh:<4d} -> {ow:4d}x{oh:<4d} | "
            f"cell {cw:2d}x{ch:<2d} ({res['columns']:2d}x{res['rows']}) | "
            f"worldH={res['world_height']:.3f} groundOff={res['ground_offset']:.3f} | "
            f"{size_str} | frames={res['row_frames']}"
        )

    if not dry_run:
        print(f"\nTotal: {len(sprites)} sprites | {format_size(total_bytes)}")
        manifest_out = recipe.get("manifestOut")
        if manifest_out:
            manifest_path = (base_dir / manifest_out).resolve()
            manifest_path.parent.mkdir(parents=True, exist_ok=True)
            manifest_path.write_text(
                json.dumps({"sprites": manifest_sprites}, indent=2) + "\n",
                encoding="utf-8",
            )
            print(f"Wrote manifest snippet: {manifest_path}")

    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Pivot-safe, foot-grounded pixel-art sprite prep for Stapler Engine."
    )
    parser.add_argument(
        "inputs",
        nargs="*",
        type=Path,
        help="Input PNG sprite sheet(s) in direct mode.",
    )
    parser.add_argument(
        "--recipe",
        type=Path,
        help="Path to a declarative sprites.recipe.json file.",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        help="Output directory (required in direct mode).",
    )
    parser.add_argument(
        "--mode",
        choices=("sheet", "trim"),
        default="sheet",
        help="Direct mode processing strategy (default: sheet).",
    )
    parser.add_argument("--src-cell-w", type=int, default=100, help="Source cell width (px).")
    parser.add_argument("--src-cell-h", type=int, default=100, help="Source cell height (px).")
    parser.add_argument("--pad-x", type=int, default=2, help="Horizontal cell padding (px).")
    parser.add_argument("--pad-top", type=int, default=2, help="Top cell padding (px).")
    parser.add_argument("--pad-bottom", type=int, default=0, help="Min bottom padding (px).")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Analyze sheets and preview output geometry without writing files.",
    )

    args = parser.parse_args(argv)

    if args.recipe:
        if args.inputs:
            parser.error("Do not pass positional inputs when using --recipe.")
        return run_recipe(args.recipe, dry_run=args.dry_run)

    if not args.inputs:
        parser.error("Provide --recipe <file> or one or more input PNG files.")
    if not args.out_dir:
        parser.error("--out-dir is required in direct mode.")

    for src in args.inputs:
        sprite_id = slugify_stem(src)
        out_path = args.out_dir.resolve() / f"{sprite_id}.png"
        if args.mode == "sheet":
            res = prep_sheet(
                sprite_id=sprite_id,
                src=src.resolve(),
                out_path=out_path,
                src_cell_w=args.src_cell_w,
                src_cell_h=args.src_cell_h,
                pad_x=args.pad_x,
                pad_top=args.pad_top,
                pad_bottom=args.pad_bottom,
                feet_row=0,
                out_cell_w_override=None,
                out_cell_h_override=None,
                world_height=None,
                pixels_per_unit=16.0,
                animations=None,
                dry_run=args.dry_run,
            )
        else:
            res = prep_trim(
                sprite_id=sprite_id,
                src=src.resolve(),
                out_path=out_path,
                pad=1,
                world_height=None,
                pixels_per_unit=16.0,
                dry_run=args.dry_run,
            )
        ow, oh = res["out_size"]
        cw, ch = res["cell_size"]
        print(
            f"  [{args.mode}] {sprite_id}.png -> {ow}x{oh} "
            f"(cell {cw}x{ch}, groundOffset={res['ground_offset']:.3f})"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
