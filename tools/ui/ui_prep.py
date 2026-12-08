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


def process_recipe(recipe_path: Path) -> None:
    recipe: dict[str, Any] = json.loads(recipe_path.read_text(encoding="utf-8"))
    base_dir = recipe_path.parent
    source_root = (base_dir / recipe["sourceDir"]).resolve()

    if not source_root.exists():
        raise FileNotFoundError(f"Source directory not found: {source_root}")

    for asset in recipe.get("assets", []):
        asset_root = (
            (base_dir / asset["sourceDir"]).resolve()
            if asset.get("sourceDir")
            else source_root
        )
        src = asset_root / asset["source"]
        dst = (base_dir / asset["out"]).resolve()
        dst.parent.mkdir(parents=True, exist_ok=True)
        mode = asset.get("mode", "copy")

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
