#!/usr/bin/env python3
"""
cg_cutout.py — Extract clean transparent RGBA cutouts from solid/chroma-keyed
CG subject plates (characters, owls, props) for Stapler Engine layered CGs.

Uses border flood-fill + optional high-saturation interior chroma hole removal,
boundary despill (eliminating magenta/green halos), soft alpha ramp, and tight
cropping so subjects composite cleanly onto pixel-locked background plates.
"""

from __future__ import annotations

import argparse
from collections import deque
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter


def parse_hex_color(value: str) -> tuple[int, int, int]:
    s = value.strip().lstrip("#")
    if len(s) != 6:
        raise ValueError(f"Expected #RRGGBB hex color, got: {value!r}")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))


def detect_corner_key(img: Image.Image) -> tuple[int, int, int]:
    w, h = img.size
    samples: list[tuple[int, int, int]] = []
    inset = max(2, min(w, h) // 64)
    for sx, sy in (
        (inset, inset),
        (w - 1 - inset, inset),
        (inset, h - 1 - inset),
        (w - 1 - inset, h - 1 - inset),
        (w // 2, inset),
        (inset, h // 2),
        (w - 1 - inset, h // 2),
    ):
        r, g, b = img.getpixel((sx, sy))[:3]
        samples.append((r, g, b))
    # Median per channel resists one corner containing part of the subject
    rs = sorted(c[0] for c in samples)
    gs = sorted(c[1] for c in samples)
    bs = sorted(c[2] for c in samples)
    mid = len(samples) // 2
    return (rs[mid], gs[mid], bs[mid])


def rgb_saturation(rgb: tuple[int, int, int]) -> int:
    return max(rgb) - min(rgb)


def rgb_dist(a: tuple[int, int, int], b: tuple[int, int, int]) -> float:
    dr = a[0] - b[0]
    dg = a[1] - b[1]
    db = a[2] - b[2]
    return math.sqrt(dr * dr + dg * dg + db * db)


def despill_pixel(
    r: int, g: int, b: int, key: tuple[int, int, int], strength: float
) -> tuple[int, int, int]:
    if strength <= 0:
        return (r, g, b)
    kr, kg, kb = key
    # Magenta key (high R and B, low G)
    if kr > 180 and kb > 180 and kg < 100:
        # Suppress excess magenta bias relative to green
        avg_rb = 0.5 * (r + b)
        if avg_rb > g:
            # Pull both R and B slightly down toward a neutral/warm tone
            excess = (min(r, b) - g) * strength
            if excess > 0:
                nr = max(0, int(round(r - excess * 0.85)))
                nb = max(0, int(round(b - excess * 0.95)))
                return (nr, g, nb)
    # Green key (high G, low R and B)
    elif kg > 180 and kr < 100 and kb < 100:
        cap = max(r, b)
        if g > cap:
            ng = int(round(g - (g - cap) * strength))
            return (r, max(0, ng), b)
    # Blue key (high B, low R and G)
    elif kb > 180 and kr < 100 and kg < 100:
        cap = max(r, g)
        if b > cap:
            nb = int(round(b - (b - cap) * strength))
            return (r, g, max(0, nb))
    return (r, g, b)


def extract_cutout(
    img: Image.Image,
    key: tuple[int, int, int],
    tolerance: float = 65.0,
    softness: float = 35.0,
    despill: float = 0.85,
    erode: int = 0,
    remove_holes: bool = True,
) -> Image.Image:
    rgb_img = img.convert("RGB")
    w, h = rgb_img.size
    pixels = rgb_img.load()

    max_dist = tolerance + softness
    visited = bytearray(w * h)
    bg_mask = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def try_seed(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        d = rgb_dist(pixels[x, y], key)
        if d <= max_dist:
            visited[idx] = 1
            bg_mask[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    # Border flood-fill
    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx]:
                    d = rgb_dist(pixels[nx, ny], key)
                    if d <= max_dist:
                        visited[idx] = 1
                        bg_mask[idx] = 1
                        q.append((nx, ny))

    # Optionally remove enclosed chroma holes (e.g. gap between arm & torso)
    # Only enabled automatically if the key color is strongly saturated chroma
    if remove_holes and rgb_saturation(key) >= 120:
        hole_tol = tolerance * 0.85
        for y in range(h):
            row = y * w
            for x in range(w):
                idx = row + x
                if not bg_mask[idx]:
                    if rgb_dist(pixels[x, y], key) <= hole_tol:
                        bg_mask[idx] = 1

    out = Image.new("RGBA", (w, h))
    out_px = out.load()

    # Pass 1: assign alpha from distance on background/boundary pixels
    for y in range(h):
        row = y * w
        for x in range(w):
            r, g, b = pixels[x, y]
            idx = row + x
            if bg_mask[idx]:
                d = rgb_dist((r, g, b), key)
                if d <= tolerance:
                    out_px[x, y] = (0, 0, 0, 0)
                else:
                    t = (d - tolerance) / max(softness, 1e-5)
                    a = max(0, min(255, int(round(t * 255))))
                    dr, dg, db = despill_pixel(r, g, b, key, despill)
                    out_px[x, y] = (dr, dg, db, a)
            else:
                out_px[x, y] = (r, g, b, 255)

    # Pass 2: boundary despill on opaque pixels within 2px of transparent area
    if despill > 0:
        alpha_band = out.getchannel("A")
        # Dilate transparency (MinFilter on alpha shrinks opaque region by 1-2px)
        inner = alpha_band.filter(ImageFilter.MinFilter(5))
        a_px = alpha_band.load()
        in_px = inner.load()
        for y in range(h):
            for x in range(w):
                if a_px[x, y] > 0 and in_px[x, y] < 250:
                    r, g, b, a = out_px[x, y]
                    dr, dg, db = despill_pixel(r, g, b, key, despill)
                    out_px[x, y] = (dr, dg, db, a)

    # Optional subtle edge erosion to shave 1px JPEG chroma bleed
    if erode > 0:
        a = out.getchannel("A")
        for _ in range(erode):
            a = a.filter(ImageFilter.MinFilter(3))
        a = a.filter(ImageFilter.GaussianBlur(0.5))
        out.putalpha(a)

    return out


def trim_transparent(img: Image.Image, pad: int = 4) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return img
    x0, y0, x1, y1 = bbox
    w, h = img.size
    x0 = max(0, x0 - pad)
    y0 = max(0, y0 - pad)
    x1 = min(w, x1 + pad)
    y1 = min(h, y1 + pad)
    return img.crop((x0, y0, x1, y1))


def save_cutout_preview(cutout: Image.Image, preview_path: Path) -> None:
    cw, ch = cutout.size
    max_side = 520
    scale = min(1.0, max_side / max(cw, ch, 1))
    pw, ph = max(1, int(cw * scale)), max(1, int(ch * scale))
    thumb = cutout.resize((pw, ph), Image.Resampling.LANCZOS)

    pad = 24
    panel_w = pw + pad * 2
    panel_h = ph + pad * 2 + 24
    sheet = Image.new("RGB", (panel_w * 2, panel_h), (28, 32, 40))
    draw = ImageDraw.Draw(sheet)

    # Left panel: checkerboard
    tile = 16
    for y in range(24, panel_h, tile):
        for x in range(0, panel_w, tile):
            c = (210, 214, 222) if ((x // tile + y // tile) % 2 == 0) else (176, 182, 192)
            draw.rectangle([x, y, min(x + tile, panel_w), min(y + tile, panel_h)], fill=c)
    sheet.paste(thumb, (pad, 24 + pad), thumb)

    # Right panel: dark slate
    draw.rectangle([panel_w, 24, panel_w * 2, panel_h], fill=(24, 28, 36))
    sheet.paste(thumb, (panel_w + pad, 24 + pad), thumb)

    draw.text((10, 6), f"Cutout ({cw}x{ch}) — Checkerboard", fill=(235, 238, 245))
    draw.text((panel_w + 10, 6), "Dark Background Halo Check", fill=(235, 238, 245))

    preview_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(preview_path, format="PNG")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Extract a clean transparent RGBA cutout from a solid/chroma-keyed image."
    )
    parser.add_argument("input", type=Path, help="Input RGB/RGBA image with solid backdrop.")
    parser.add_argument("--out", type=Path, required=True, help="Output transparent PNG path.")
    parser.add_argument(
        "--key",
        default="auto",
        help="Chroma key color (#RRGGBB) or 'auto' (default: auto-detect from corners).",
    )
    parser.add_argument("--tolerance", type=float, default=65.0, help="Hard cutout RGB distance.")
    parser.add_argument("--softness", type=float, default=35.0, help="Soft edge RGB distance ramp.")
    parser.add_argument("--despill", type=float, default=0.85, help="Boundary spill suppression (0..1).")
    parser.add_argument("--erode", type=int, default=0, help="Optional 1px alpha edge choke passes.")
    parser.add_argument("--no-holes", action="store_true", help="Disable interior chroma hole removal.")
    parser.add_argument("--no-trim", action="store_true", help="Keep original canvas size without cropping.")
    parser.add_argument("--pad", type=int, default=4, help="Transparent padding when trimming.")
    parser.add_argument("--preview", type=Path, default=None, help="Optional diagnostic preview PNG.")
    args = parser.parse_args()

    src = Image.open(args.input).convert("RGB")
    key = detect_corner_key(src) if args.key.lower() == "auto" else parse_hex_color(args.key)
    print(f"[cg_cutout] {args.input.name}: key=#{key[0]:02x}{key[1]:02x}{key[2]:02x} (sat={rgb_saturation(key)})")

    cutout = extract_cutout(
        src,
        key=key,
        tolerance=args.tolerance,
        softness=args.softness,
        despill=args.despill,
        erode=args.erode,
        remove_holes=not args.no_holes,
    )
    if not args.no_trim:
        cutout = trim_transparent(cutout, pad=args.pad)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    cutout.save(args.out, format="PNG", optimize=True)
    print(f"[cg_cutout] Wrote {args.out} ({cutout.size[0]}x{cutout.size[1]})")

    if args.preview:
        save_cutout_preview(cutout, args.preview)
        print(f"[cg_cutout] Preview: {args.preview}")


if __name__ == "__main__":
    main()
