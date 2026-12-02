#!/usr/bin/env python3
"""
cg_compose.py — Deterministic layered CG compositor for Stapler Engine.

Reads a declarative *.cg.json recipe and composites pixel-locked multi-beat
visual-novel CG sequences (empty background plate + transparent character/prop
cutouts + optional contact shadows & subtle lighting tint) into crisp PNGs
plus a contact-sheet preview with a bottom dialogue-box safe-zone guide.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter


def parse_hex_color(value: str) -> tuple[int, int, int]:
    s = value.strip().lstrip("#")
    if len(s) != 6:
        raise ValueError(f"Expected #RRGGBB hex color, got: {value!r}")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16))


def resolve_coord(val: float, extent: int) -> int:
    # Values in [-2.0, 2.0] are treated as normalized fractions of canvas extent
    if -2.0 <= val <= 2.0:
        return int(round(val * extent))
    return int(round(val))


def fit_image(img: Image.Image, target_w: int, target_h: int, mode: str) -> Image.Image:
    w, h = img.size
    if mode == "stretch":
        return img.resize((target_w, target_h), Image.Resampling.LANCZOS)
    if mode == "cover":
        scale = max(target_w / w, target_h / h)
        nw, nh = int(round(w * scale)), int(round(h * scale))
        resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
        ox = (nw - target_w) // 2
        oy = (nh - target_h) // 2
        return resized.crop((ox, oy, ox + target_w, oy + target_h))
    # contain
    scale = min(target_w / w, target_h / h)
    nw, nh = int(round(w * scale)), int(round(h * scale))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    canvas.paste(resized, ((target_w - nw) // 2, (target_h - nh) // 2), resized)
    return canvas


def apply_tint(img: Image.Image, tint_hex: str, strength: float) -> Image.Image:
    if strength <= 0:
        return img
    tr, tg, tb = parse_hex_color(tint_hex)
    r, g, b, a = img.split()
    solid = Image.new("RGB", img.size, (tr, tg, tb))
    blended = Image.blend(Image.merge("RGB", (r, g, b)), solid, min(1.0, max(0.0, strength)))
    br, bg, bb = blended.split()
    return Image.merge("RGBA", (br, bg, bb, a))


def apply_brightness(img: Image.Image, factor: float) -> Image.Image:
    if abs(factor - 1.0) < 1e-4:
        return img
    r, g, b, a = img.split()
    rgb = ImageEnhance.Brightness(Image.merge("RGB", (r, g, b))).enhance(factor)
    br, bg, bb = rgb.split()
    return Image.merge("RGBA", (br, bg, bb, a))


def apply_opacity(img: Image.Image, opacity: float) -> Image.Image:
    if opacity >= 0.999:
        return img
    r, g, b, a = img.split()
    a = a.point(lambda p: int(round(p * max(0.0, opacity))))
    return Image.merge("RGBA", (r, g, b, a))


def draw_contact_shadow(
    canvas: Image.Image,
    px: int,
    py: int,
    lw: int,
    lh: int,
    spec: dict[str, Any],
) -> None:
    rx_val = float(spec.get("rx", 0.35))
    ry_val = float(spec.get("ry", 0.08))
    rx = int(round(rx_val * lw)) if rx_val <= 2.0 else int(round(rx_val))
    ry = int(round(ry_val * lh)) if ry_val <= 2.0 else int(round(ry_val))
    ox = int(round(float(spec.get("offsetX", 0))))
    oy = int(round(float(spec.get("offsetY", 0))))
    opacity = float(spec.get("opacity", 0.30))
    blur = float(spec.get("blur", 10.0))
    color = parse_hex_color(spec.get("color", "#0c1018"))

    cx = px + lw // 2 + ox
    cy = py + lh + oy
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    alpha = max(0, min(255, int(round(opacity * 255))))
    draw.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(color[0], color[1], color[2], alpha))
    if blur > 0:
        layer = layer.filter(ImageFilter.GaussianBlur(blur))
    canvas.alpha_composite(layer)


def render_beat(
    beat: dict[str, Any],
    base_dir: Path,
    width: int,
    height: int,
) -> Image.Image:
    bg_hex = beat.get("background", "#0e1017")
    bg_rgb = parse_hex_color(bg_hex)
    canvas = Image.new("RGBA", (width, height), (bg_rgb[0], bg_rgb[1], bg_rgb[2], 255))

    for layer in beat.get("layers", []):
        if layer.get("enabled", True) is False:
            continue
        src_path = (base_dir / layer["src"]).resolve()
        if not src_path.exists():
            raise FileNotFoundError(f"Missing layer asset: {src_path}")
        img = Image.open(src_path).convert("RGBA")

        if "crop" in layer:
            cx0, cy0, cx1, cy1 = layer["crop"]
            iw, ih = img.size
            img = img.crop((
                resolve_coord(cx0, iw),
                resolve_coord(cy0, ih),
                resolve_coord(cx1, iw),
                resolve_coord(cy1, ih),
            ))

        if layer.get("flipX", False):
            img = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)

        if "fit" in layer:
            img = fit_image(img, width, height, str(layer["fit"]))
            px, py = 0, 0
        else:
            iw, ih = img.size
            if "heightFrac" in layer:
                target_h = max(1, int(round(float(layer["heightFrac"]) * height)))
                target_w = max(1, int(round(iw * (target_h / ih))))
                img = img.resize((target_w, target_h), Image.Resampling.LANCZOS)
            elif "scale" in layer:
                sc = float(layer["scale"])
                if abs(sc - 1.0) > 1e-4:
                    img = img.resize(
                        (max(1, int(round(iw * sc))), max(1, int(round(ih * sc)))),
                        Image.Resampling.LANCZOS,
                    )
            if "rotate" in layer and abs(float(layer["rotate"])) > 1e-3:
                img = img.rotate(
                    float(layer["rotate"]),
                    resample=Image.Resampling.BICUBIC,
                    expand=True,
                )
            lw, lh = img.size
            anchor = layer.get("anchor", [0.5, 1.0])
            ax, ay = float(anchor[0]), float(anchor[1])
            tx = resolve_coord(float(layer.get("x", 0.5)), width)
            ty = resolve_coord(float(layer.get("y", 0.5)), height)
            px = int(round(tx - lw * ax))
            py = int(round(ty - lh * ay))

        if "brightness" in layer:
            img = apply_brightness(img, float(layer["brightness"]))
        if "tint" in layer:
            tint_hex, tint_strength = layer["tint"]
            img = apply_tint(img, str(tint_hex), float(tint_strength))
        if "opacity" in layer:
            img = apply_opacity(img, float(layer["opacity"]))

        if "contactShadow" in layer and layer["contactShadow"]:
            draw_contact_shadow(canvas, px, py, img.size[0], img.size[1], layer["contactShadow"])

        # Composite with clipping support (handles negative px/py cleanly)
        overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        overlay.paste(img, (px, py), img)
        canvas.alpha_composite(overlay)

    return canvas.convert("RGB")


def save_contact_sheet(
    rendered: list[tuple[str, Image.Image]],
    preview_path: Path,
    safe_zone_bottom: float = 0.30,
) -> None:
    if not rendered:
        return
    cols = min(len(rendered), 2 if len(rendered) > 3 else len(rendered))
    rows = (len(rendered) + cols - 1) // cols
    tw, th = 688, 384
    header_h = 28
    pad = 16
    sheet_w = cols * (tw + pad) + pad
    sheet_h = rows * (th + header_h + pad) + pad
    sheet = Image.new("RGB", (sheet_w, sheet_h), (20, 23, 30))
    draw = ImageDraw.Draw(sheet)

    for idx, (beat_id, img) in enumerate(rendered):
        r = idx // cols
        c = idx % cols
        ox = pad + c * (tw + pad)
        oy = pad + r * (th + header_h + pad)
        draw.text((ox + 4, oy + 6), f"{idx + 1}. {beat_id}", fill=(235, 240, 248))
        thumb = img.resize((tw, th), Image.Resampling.LANCZOS)
        sheet.paste(thumb, (ox, oy + header_h))
        # Draw dashed dialogue-box safe-zone guide
        if safe_zone_bottom > 0:
            sy = oy + header_h + int(round(th * (1.0 - safe_zone_bottom)))
            for dx in range(ox, ox + tw, 16):
                draw.line([(dx, sy), (min(dx + 8, ox + tw), sy)], fill=(90, 210, 255), width=2)
            draw.text(
                (ox + 8, sy + 4),
                f"Dialogue box zone (~{int(round(safe_zone_bottom * 100))}%)",
                fill=(140, 225, 255),
            )

    preview_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(preview_path, format="PNG")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Compose multi-beat layered visual-novel CGs from a *.cg.json recipe."
    )
    parser.add_argument("recipe", type=Path, help="Path to *.cg.json recipe file.")
    parser.add_argument("--dry-run", action="store_true", help="Validate recipe paths without writing PNGs.")
    args = parser.parse_args()

    recipe_path = args.recipe.resolve()
    recipe = json.loads(recipe_path.read_text(encoding="utf-8"))
    base_dir = recipe_path.parent
    width = int(recipe.get("width", 1376))
    height = int(recipe.get("height", 768))
    safe_zone_bottom = float(recipe.get("safeZoneBottom", 0.30))

    out_dirs = [recipe.get("outDir", ".")]
    if "extraOutDirs" in recipe:
        out_dirs.extend(recipe["extraOutDirs"])
    resolved_out_dirs = [(base_dir / d).resolve() for d in out_dirs]

    rendered: list[tuple[str, Image.Image]] = []
    for beat in recipe.get("beats", []):
        beat_id = beat["id"]
        if args.dry_run:
            for layer in beat.get("layers", []):
                if layer.get("enabled", True) is False:
                    continue
                p = (base_dir / layer["src"]).resolve()
                if not p.exists():
                    raise FileNotFoundError(f"Missing layer asset: {p}")
            print(f"[cg_compose] OK (dry-run): {beat_id}")
            continue

        img = render_beat(beat, base_dir, width, height)
        rendered.append((beat_id, img))
        for out_dir in resolved_out_dirs:
            out_dir.mkdir(parents=True, exist_ok=True)
            out_file = out_dir / f"{beat_id}.png"
            img.save(out_file, format="PNG", optimize=True)
            print(f"[cg_compose] Wrote {out_file} ({width}x{height})")

    if not args.dry_run and "previewOut" in recipe and rendered:
        preview_path = (base_dir / recipe["previewOut"]).resolve()
        save_contact_sheet(rendered, preview_path, safe_zone_bottom=safe_zone_bottom)
        print(f"[cg_compose] Contact sheet: {preview_path}")


if __name__ == "__main__":
    main()
