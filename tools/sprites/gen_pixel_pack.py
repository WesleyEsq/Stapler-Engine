#!/usr/bin/env python3
"""
Generates crisp 16x16 pixel-art crop stage sheets and floor tilesets
for Stapler Engine 2.5D farming prototypes.
"""

from __future__ import annotations

from pathlib import Path
from PIL import Image


def paint_grid(img: Image.Image, ox: int, oy: int, rows: list[str], palette: dict[str, tuple[int, int, int, int]]) -> None:
    for r, line in enumerate(rows):
        for c, ch in enumerate(line):
            color = palette.get(ch)
            if color:
                img.putpixel((ox + c, oy + r), color)


def generate_onion_stages(out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img = Image.new("RGBA", (64, 16), (0, 0, 0, 0))

    pal = {
        ".": (0, 0, 0, 0),
        "k": (36, 26, 22, 255),       # dark pixel outline
        "d": (92, 60, 36, 255),       # soil mound
        "s": (235, 208, 146, 255),    # pale onion seed
        "g": (86, 173, 66, 255),      # mid green shoot
        "h": (146, 224, 96, 255),     # highlight green
        "f": (52, 120, 46, 255),      # dark green shadow
        "o": (238, 206, 134, 255),    # onion bulb cream/gold
        "w": (255, 240, 198, 255),    # bulb highlight
        "b": (184, 132, 68, 255),     # bulb shade
    }

    # Cell 0: seed (tucked into soil mound)
    stage0 = [
        "................",
        "................",
        "................",
        "................",
        "................",
        "................",
        "................",
        "................",
        "................",
        "................",
        "......k..k......",
        ".....kskksk.....",
        "....kddkkddk....",
        "...kddddddddk...",
        "..kddddddddddk..",
        "..kkkkkkkkkkkk..",
    ]

    # Cell 1: sprout (two crisp green shoots)
    stage1 = [
        "................",
        "................",
        "................",
        "................",
        "................",
        "................",
        ".......kk.......",
        "......khhk..kk..",
        "......kggk.khhk.",
        ".......kgkkggk..",
        ".......kfgfggk..",
        "......kddkkddk..",
        ".....kddddddddk.",
        "....kddddddddddk",
        "....kkkkkkkkkkkk",
        "................",
    ]

    # Cell 2: growing (tall chive-like stalks)
    stage2 = [
        "................",
        "................",
        "................",
        ".....kk...kk....",
        "....khhk.khhk...",
        "....kggk.kggk.kk",
        "....kggk.kggkkhk",
        ".....kgk.kggkggk",
        ".....kfk.kfgfggk",
        "......kfkfggkfk.",
        "......kggggggk..",
        ".....kddffffddk.",
        "....kddddddddddk",
        "....kkkkkkkkkkkk",
        "................",
        "................",
    ]

    # Cell 3: mature (plump golden-cream onion bulb + lush tops)
    stage3 = [
        "......kk.kk.....",
        ".....khhkhhk....",
        "....kggkgggk.kk.",
        "....kggkgggkhhk.",
        ".....kfkggkggk..",
        ".....kfgggffk...",
        "......kggggk....",
        ".....kkfffkk....",
        "....kwwwwwook...",
        "...kwwwooooobk..",
        "...kwoooooooobk.",
        "...koooooooobbk.",
        "....kobbbbbbbk..",
        "....kddddddddk..",
        ".....kkkkkkkk...",
        "................",
    ]

    for idx, grid in enumerate((stage0, stage1, stage2, stage3)):
        paint_grid(img, idx * 16, 0, grid, pal)

    img.save(out_path, format="PNG", optimize=True)


def generate_meadow_tiles(out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img = Image.new("RGBA", (64, 16), (0, 0, 0, 0))

    # Tile 0: meadow grass A
    g_base = (109, 166, 78, 255)
    g_light = (128, 186, 90, 255)
    g_dark = (92, 146, 65, 255)
    clover = (232, 236, 178, 255)

    for y in range(16):
        for x in range(16):
            c = g_base
            if (x * 7 + y * 13) % 19 == 0:
                c = g_light
            elif (x * 11 + y * 5) % 23 == 0:
                c = g_dark
            img.putpixel((x, y), c)

    # Tile 1: meadow grass B (with tiny clover flecks)
    for y in range(16):
        for x in range(16):
            c = g_base
            if (x * 5 + y * 11) % 17 == 0:
                c = g_light
            elif (x * 13 + y * 3) % 21 == 0:
                c = g_dark
            img.putpixel((16 + x, y), c)
    for cx, cy in ((3, 4), (11, 10), (7, 13)):
        img.putpixel((16 + cx, cy), clover)
        img.putpixel((16 + cx + 1, cy), g_light)

    # Tile 2: warm dirt path
    d_base = (176, 132, 86, 255)
    d_light = (194, 150, 102, 255)
    d_dark = (152, 110, 68, 255)
    for y in range(16):
        for x in range(16):
            c = d_base
            if (x * 9 + y * 7) % 15 == 0:
                c = d_light
            elif (x * 13 + y * 11) % 17 == 0:
                c = d_dark
            img.putpixel((32 + x, y), c)

    # Tile 3: cobblestone barn apron
    s_base = (148, 146, 140, 255)
    s_light = (174, 172, 165, 255)
    s_dark = (114, 112, 108, 255)
    for y in range(16):
        for x in range(16):
            mortar = (y % 8 == 0) or ((x + (y // 8) * 4) % 8 == 0)
            if mortar:
                c = s_dark
            elif (x + y) % 5 == 0:
                c = s_light
            else:
                c = s_base
            img.putpixel((48 + x, y), c)

    img.save(out_path, format="PNG", optimize=True)


if __name__ == "__main__":
    root = Path("games/fortress-meadow/public/assets")
    generate_onion_stages(root / "sprites" / "onion_stages.png")
    generate_meadow_tiles(root / "tiles" / "meadow_tiles.png")
    print("Generated onion_stages.png and meadow_tiles.png")
