#!/usr/bin/env python3
"""
Declarative UI asset extractor for Stapler Engine games.

Reads a `ui.recipe.json` file and promotes ONLY the minimal game-ready PNG crops,
recolored variants, and TTF fonts from a gitignored third-party pack inside
`asset-src/` into `public/assets/`.

Usage:
    python3 tools/ui/ui_prep.py --recipe games/fortress-meadow/ui.recipe.json
"""

from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path
from typing import Any

from PIL import Image


def parse_hex_rgb(hex_str: str) -> tuple[int, int, int]:
    cleaned = hex_str.strip().lstrip("#")
    if len(cleaned) != 6:
        raise ValueError(f"Invalid hex color: {hex_str}")
    return (int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16))


def apply_palette_map(img: Image.Image, palette_map: dict[str, str]) -> Image.Image:
    lut = {parse_hex_rgb(k): parse_hex_rgb(v) for k, v in palette_map.items()}
    rgba = img.convert("RGBA")
    out = rgba.copy()
    pixels = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = pixels[x, y]
            if a == 0:
                continue
            mapped = lut.get((r, g, b))
            if mapped is not None:
                pixels[x, y] = (mapped[0], mapped[1], mapped[2], a)
    return out


def build_wood_bolt_icon(asset: dict[str, Any]) -> Image.Image:
    """Builds a 24x23 Sprout-style wood-inlay lightning bolt matching icon_heart."""
    w, h = 24, 23
    bolt_mask = [
        "........................",
        "........................",
        "............######......",
        "...........######.......",
        "..........######........",
        ".........######.........",
        "........######..........",
        ".......######...........",
        ".....############.......",
        ".....############.......",
        "...........######.......",
        "..........######........",
        ".........######.........",
        "........#####...........",
        ".......#####............",
        "......####..............",
        ".....###................",
        "....##..................",
        "........................",
        "........................",
        "........................",
        "........................",
        "........................",
    ]
    inside = {
        (x, y)
        for y, row in enumerate(bolt_mask)
        for x, ch in enumerate(row)
        if ch == "#"
    }

    def dist_sq(x: int, y: int, pts: set[tuple[int, int]]) -> int:
        return min((x - px) ** 2 + (y - py) ** 2 for px, py in pts)

    cream: set[tuple[int, int]] = set()
    for y in range(h):
        for x in range(w):
            if (x, y) not in inside and dist_sq(x, y, inside) <= 2:
                cream.add((x, y))

    core_and_cream = inside | cream
    wood: set[tuple[int, int]] = set()
    for y in range(h):
        for x in range(w):
            if (x, y) not in core_and_cream and dist_sq(x, y, core_and_cream) <= 2:
                wood.add((x, y))

    all_inner = core_and_cream | wood
    outline: set[tuple[int, int]] = set()
    for y in range(h):
        for x in range(w):
            if (x, y) not in all_inner and dist_sq(x, y, all_inner) <= 1:
                outline.add((x, y))

    ramp: list[str] = asset.get(
        "ramp",
        ["#ffffff", "#fff275", "#f5d749", "#e0b634", "#c49423"],
    )
    cream_hex = str(asset.get("creamColor", "#fdfdee"))

    def rgba(hex_str: str) -> tuple[int, int, int, int]:
        r, g, b = parse_hex_rgb(hex_str)
        return (r, g, b, 255)

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    for x, y in outline:
        out.putpixel((x, y), rgba("#90625d"))
    for x, y in wood:
        shade = "#b68962" if (y < 13 and (x + y) < 27) else "#aa7959"
        out.putpixel((x, y), rgba(shade))
    for x, y in cream:
        out.putpixel((x, y), rgba(cream_hex))
    for x, y in inside:
        t = x * 0.4 + y * 0.85
        if (x, y) in {(12, 3), (13, 3), (12, 4), (7, 8), (8, 8)}:
            col = ramp[0]
        elif t < 10.5:
            col = ramp[1]
        elif t < 13.8:
            col = ramp[2]
        elif t < 16.5:
            col = ramp[3]
        else:
            col = ramp[4]
        out.putpixel((x, y), rgba(col))

    scale = int(asset.get("scale", 1))
    if scale > 1:
        out = out.resize((w * scale, h * scale), Image.Resampling.NEAREST)
    return out


def build_seed_bag_icon(asset: dict[str, Any]) -> Image.Image:
    """Builds a 16x16 pixel-art seed pouch matching 16x16 hotbar tool icons."""
    grid = [
        "................",
        "................",
        ".....OOOOOO.....",
        "....OMLLLLMO....",
        "....OMMMMMDO....",
        ".....OOTTTO.....",
        "....OMLLLLMO....",
        "...OMLLLLMMDO...",
        "..OMLPWWgGPmDO..",
        "..OMLWWgGGWmDO..",
        "..OMLWWGGgWmDO..",
        "..OMLWWWgWWmDO..",
        "..OMDDDDDDDDDO..",
        "...OOOOOOOOOO...",
        "................",
        "................",
    ]
    pal = {
        "O": (20, 16, 19, 255),
        "L": (232, 200, 148, 255),
        "M": (196, 148, 96, 255),
        "m": (176, 128, 78, 255),
        "D": (146, 98, 56, 255),
        "T": (218, 164, 56, 255),
        "W": (250, 242, 222, 255),
        "P": (236, 224, 198, 255),
        "G": (132, 212, 76, 255),
        "g": (68, 134, 38, 255),
    }
    out = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            if ch in pal:
                out.putpixel((x, y), pal[ch])
    scale = int(asset.get("scale", 3))
    if scale > 1:
        out = out.resize((16 * scale, 16 * scale), Image.Resampling.NEAREST)
    return out


def process_recipe(recipe_path: Path) -> None:
    recipe: dict[str, Any] = json.loads(recipe_path.read_text(encoding="utf-8"))
    base_dir = recipe_path.parent
    source_root = (base_dir / recipe["sourceDir"]).resolve()

    if not source_root.exists():
        raise FileNotFoundError(f"Source directory not found: {source_root}")

    for asset in recipe.get("assets", []):
        dst = (base_dir / asset["out"]).resolve()
        dst.parent.mkdir(parents=True, exist_ok=True)
        mode = asset.get("mode", "copy")

        if mode == "wood_bolt":
            img = build_wood_bolt_icon(asset)
            img.save(dst, format="PNG")
            print(f"[wood_bolt] {asset['id']} ({img.width}x{img.height}) -> {asset['out']}")
            continue

        if mode == "seed_bag":
            img = build_seed_bag_icon(asset)
            img.save(dst, format="PNG")
            print(f"[seed_bag] {asset['id']} ({img.width}x{img.height}) -> {asset['out']}")
            continue

        asset_root = (
            (base_dir / asset["sourceDir"]).resolve()
            if asset.get("sourceDir")
            else source_root
        )
        src = asset_root / asset["source"]

        if mode == "copy":
            shutil.copy2(src, dst)
            print(f"[copy] {asset['id']} -> {asset['out']}")
            continue

        if mode == "crop":
            img = Image.open(src).convert("RGBA")
            crop = asset.get("crop")
            if crop is not None:
                x0, y0, x1, y1 = crop
                img = img.crop((int(x0), int(y0), int(x1), int(y1)))
            palette_map = asset.get("paletteMap")
            if palette_map:
                img = apply_palette_map(img, palette_map)
            scale = int(asset.get("scale", 1))
            if scale > 1:
                img = img.resize(
                    (img.width * scale, img.height * scale),
                    Image.Resampling.NEAREST,
                )
            img.save(dst, format="PNG")
            print(f"[crop] {asset['id']} ({img.width}x{img.height}) -> {asset['out']}")
            continue

        raise ValueError(f"Unsupported mode '{mode}' for asset '{asset.get('id')}'")


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare declarative UI assets from recipe.")
    parser.add_argument("--recipe", required=True, help="Path to ui.recipe.json")
    args = parser.parse_args()
    process_recipe(Path(args.recipe).resolve())


if __name__ == "__main__":
    main()
