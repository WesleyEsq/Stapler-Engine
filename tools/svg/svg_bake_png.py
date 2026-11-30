#!/usr/bin/env python3
"""Bake SVG sprites and portraits declared in a game's `game.manifest.json` into PNGs."""

from __future__ import annotations

import argparse
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Dict, List, Tuple

from svg_common import parse_viewbox, register_svg_namespaces, render_svg_to_png


def resolve_public_asset(game_dir: Path, asset_url: str) -> Path:
    rel = asset_url.lstrip("/")
    public_candidate = game_dir / "public" / rel
    if public_candidate.exists():
        return public_candidate
    return game_dir / rel


def infer_portrait_dimensions(svg_path: Path, target_height: int) -> Tuple[int, int]:
    register_svg_namespaces()
    root = ET.parse(svg_path).getroot()
    vb = parse_viewbox(root)
    if vb is None or vb[3] <= 0:
        return target_height, target_height
    _, _, vb_w, vb_h = vb
    width = max(1, round((vb_w / vb_h) * target_height))
    return width, target_height


def collect_bake_jobs(
    game_dir: Path,
    manifest: dict,
    out_dir: Path,
    portrait_height: int,
) -> List[Tuple[Path, Path, int, int]]:
    jobs: Dict[Path, Tuple[Path, int, int]] = {}

    sprites = manifest.get("sprites") or {}
    for spr in sprites.values():
        if not isinstance(spr, dict):
            continue
        svg_url = spr.get("svgUrl")
        if not isinstance(svg_url, str) or not svg_url.lower().endswith(".svg"):
            continue
        src = resolve_public_asset(game_dir, svg_url)
        if not src.is_file():
            raise FileNotFoundError(f"Sprite SVG not found: {src}")
        w = int(spr.get("renderWidth", 512))
        h = int(spr.get("renderHeight", 512))
        rel = Path(svg_url.lstrip("/")).with_suffix(".png")
        dst = out_dir / rel
        if src not in jobs:
            jobs[src] = (dst, w, h)

    portraits = manifest.get("portraits") or {}
    for poses in portraits.values():
        if not isinstance(poses, dict):
            continue
        for url in poses.values():
            if not isinstance(url, str) or not url.lower().endswith(".svg"):
                continue
            src = resolve_public_asset(game_dir, url)
            if not src.is_file():
                raise FileNotFoundError(f"Portrait SVG not found: {src}")
            w, h = infer_portrait_dimensions(src, portrait_height)
            rel = Path(url.lstrip("/")).with_suffix(".png")
            dst = out_dir / rel
            if src not in jobs:
                jobs[src] = (dst, w, h)

    return [(src, dst, w, h) for src, (dst, w, h) in jobs.items()]


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Rasterize SVG sprites and portraits from game.manifest.json into PNGs.",
    )
    parser.add_argument("game_dir", type=Path, help="Path to game directory containing game.manifest.json")
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=None,
        help="Output root directory for baked PNGs (defaults to <game_dir>/baked-png)",
    )
    parser.add_argument(
        "--portrait-height",
        type=int,
        default=960,
        help="Target pixel height for baked portrait PNGs (default: 960)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print planned SVG -> PNG exports without invoking Inkscape",
    )
    args = parser.parse_args(argv)

    game_dir = args.game_dir.resolve()
    manifest_path = game_dir / "game.manifest.json"
    if not manifest_path.is_file():
        print(f"Error: missing manifest at {manifest_path}", file=sys.stderr)
        return 1

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    out_dir = (args.out_dir if args.out_dir is not None else game_dir / "baked-png").resolve()
    jobs = collect_bake_jobs(game_dir, manifest, out_dir, args.portrait_height)

    for src, dst, w, h in jobs:
        if args.dry_run:
            print(f"[DRY-RUN] {src} -> {dst} ({w}x{h})")
        else:
            print(f"[BAKE] {src.name} -> {dst} ({w}x{h})")
            render_svg_to_png(src, dst, w, h)

    print(f"{'Planned' if args.dry_run else 'Baked'} {len(jobs)} PNG asset(s) under {out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
