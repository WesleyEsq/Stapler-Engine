#!/usr/bin/env python3
"""
model_convert.py — Reusable 3D model conversion & curation pipeline for Stapler Engine.

Converts raw 3D source models (.obj, .fbx, .gltf, .dae, etc.) into binary glTF 2.0
(.glb) files using `assimp`, or curates/validates already-built .glb models, and
optionally strips noisy specular/IOR extensions so low-poly flat-shaded assets
render cleanly across both Three.js (@stapler/engine PropLoader) and Godot 4.

Supports two modes:
  1. Declarative recipe mode (--recipe path/to/models.recipe.json):
     Converts or copies only the curated models declared in the recipe, validates
     every output .glb, and reports triangle counts, sizes, and world bounds.
  2. Direct CLI mode (positional input files + --out-dir):
     Quick ad-hoc conversion of one or more 3D model files into .glb.

Requires `assimp` on PATH when converting non-.glb inputs.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import struct
import subprocess
import sys
from pathlib import Path
from typing import Any

GLB_MAGIC = b"glTF"
GLB_VERSION = 2
CHUNK_JSON = b"JSON"
CHUNK_BIN = b"BIN\x00"

STRIPPED_EXTENSIONS = ("KHR_materials_specular", "KHR_materials_ior")


def require_binary(name: str) -> str:
    path = shutil.which(name)
    if not path:
        raise RuntimeError(f"Required binary {name!r} was not found on PATH.")
    return path


def slugify_stem(path: Path) -> str:
    stem = path.stem.strip().lower()
    slug = re.sub(r"[^a-z0-9]+", "_", stem).strip("_")
    return slug or "model"


def read_glb_chunks(path: Path) -> tuple[dict[str, Any], bytes | None]:
    raw = path.read_bytes()
    if len(raw) < 20:
        raise ValueError(f"File too small to be a valid GLB: {path}")
    magic, version, total_len = struct.unpack_from("<4sII", raw, 0)
    if magic != GLB_MAGIC or version != GLB_VERSION:
        raise ValueError(f"Invalid GLB header in {path} (magic={magic!r}, version={version})")
    if total_len > len(raw):
        raise ValueError(f"Truncated GLB file {path}: header={total_len}, actual={len(raw)}")

    offset = 12
    gltf_json: dict[str, Any] | None = None
    bin_chunk: bytes | None = None

    while offset + 8 <= total_len:
        chunk_len, chunk_type = struct.unpack_from("<I4s", raw, offset)
        offset += 8
        chunk_data = raw[offset : offset + chunk_len]
        offset += chunk_len
        if chunk_type == CHUNK_JSON:
            gltf_json = json.loads(chunk_data.decode("utf-8"))
        elif chunk_type == CHUNK_BIN:
            bin_chunk = chunk_data

    if gltf_json is None:
        raise ValueError(f"Missing JSON chunk in GLB: {path}")
    return gltf_json, bin_chunk


def write_glb_chunks(path: Path, gltf_json: dict[str, Any], bin_chunk: bytes | None) -> None:
    json_bytes = json.dumps(gltf_json, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    # Pad JSON chunk with spaces (0x20) to 4-byte boundary per glTF 2.0 spec
    json_pad = (4 - (len(json_bytes) % 4)) % 4
    json_bytes += b" " * json_pad

    chunks = bytearray()
    chunks.extend(struct.pack("<I4s", len(json_bytes), CHUNK_JSON))
    chunks.extend(json_bytes)

    if bin_chunk is not None:
        bin_pad = (4 - (len(bin_chunk) % 4)) % 4
        padded_bin = bin_chunk + (b"\x00" * bin_pad)
        chunks.extend(struct.pack("<I4s", len(padded_bin), CHUNK_BIN))
        chunks.extend(padded_bin)

    total_len = 12 + len(chunks)
    header = struct.pack("<4sII", GLB_MAGIC, GLB_VERSION, total_len)
    path.write_bytes(header + bytes(chunks))


def clean_glb_materials(
    path: Path,
    *,
    strip_specular: bool = True,
    roughness_override: float | None = None,
) -> bool:
    """Normalizes PBR materials inside a .glb in-place; returns True if modified."""
    gltf, bin_chunk = read_glb_chunks(path)
    changed = False

    for mat in gltf.get("materials", []):
        if strip_specular and "extensions" in mat:
            exts = mat["extensions"]
            for ext_name in STRIPPED_EXTENSIONS:
                if ext_name in exts:
                    del exts[ext_name]
                    changed = True
            if not exts:
                del mat["extensions"]
                changed = True

        if roughness_override is not None:
            pbr = mat.setdefault("pbrMetallicRoughness", {})
            if pbr.get("roughnessFactor") != roughness_override:
                pbr["roughnessFactor"] = roughness_override
                changed = True
            if "metallicFactor" not in pbr:
                pbr["metallicFactor"] = 0.0
                changed = True

    if strip_specular:
        for key in ("extensionsUsed", "extensionsRequired"):
            if key in gltf:
                filtered = [e for e in gltf[key] if e not in STRIPPED_EXTENSIONS]
                if len(filtered) != len(gltf[key]):
                    changed = True
                    if filtered:
                        gltf[key] = filtered
                    else:
                        del gltf[key]

    if changed:
        write_glb_chunks(path, gltf, bin_chunk)
    return changed


def inspect_glb(path: Path) -> dict[str, Any]:
    gltf, _ = read_glb_chunks(path)
    accessors = gltf.get("accessors", [])

    mins = [float("inf"), float("inf"), float("inf")]
    maxs = [float("-inf"), float("-inf"), float("-inf")]
    verts = 0
    tris = 0

    for mesh in gltf.get("meshes", []):
        for prim in mesh.get("primitives", []):
            attrs = prim.get("attributes", {})
            pos_idx = attrs.get("POSITION")
            if pos_idx is not None and pos_idx < len(accessors):
                acc = accessors[pos_idx]
                verts += int(acc.get("count", 0))
                if "min" in acc and "max" in acc:
                    for i in range(3):
                        mins[i] = min(mins[i], float(acc["min"][i]))
                        maxs[i] = max(maxs[i], float(acc["max"][i]))
            idx_acc = prim.get("indices")
            mode = prim.get("mode", 4)  # 4 = TRIANGLES
            if mode == 4:
                if idx_acc is not None and idx_acc < len(accessors):
                    tris += int(accessors[idx_acc].get("count", 0)) // 3
                elif pos_idx is not None and pos_idx < len(accessors):
                    tris += int(accessors[pos_idx].get("count", 0)) // 3

    has_bounds = mins[0] != float("inf")
    size = [round(maxs[i] - mins[i], 2) for i in range(3)] if has_bounds else [0.0, 0.0, 0.0]
    min_y = round(mins[1], 2) if has_bounds else 0.0

    return {
        "size_bytes": path.stat().st_size,
        "verts": verts,
        "tris": tris,
        "materials": len(gltf.get("materials", [])),
        "images": len(gltf.get("images", [])),
        "size": size,
        "min_y": min_y,
    }


def format_size(num_bytes: int) -> str:
    if num_bytes >= 1024 * 1024:
        return f"{num_bytes / (1024 * 1024):.2f} MB"
    return f"{num_bytes / 1024:.1f} KB"


def process_model(
    *,
    model_id: str,
    src: Path,
    out_dir: Path,
    strip_specular: bool,
    roughness_override: float | None,
    dry_run: bool,
) -> dict[str, Any]:
    if not src.is_file():
        raise FileNotFoundError(f"Source 3D model not found: {src}")

    ext = src.suffix.lower()
    out_path = out_dir / f"{model_id}.glb"
    action = "copy" if ext == ".glb" else "convert"

    if dry_run:
        return {
            "id": model_id,
            "action": action,
            "source": src,
            "out_path": out_path,
            "dry_run": True,
        }

    out_dir.mkdir(parents=True, exist_ok=True)
    if ext == ".glb":
        shutil.copy2(src, out_path)
    else:
        require_binary("assimp")
        cmd = ["assimp", "export", str(src), str(out_path), "-f", "glb2"]
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0 or not out_path.is_file():
            raise RuntimeError(
                f"assimp failed converting {src} -> {out_path} (exit {proc.returncode}):\n"
                f"{proc.stdout}\n{proc.stderr}"
            )

    cleaned = False
    if strip_specular or roughness_override is not None:
        cleaned = clean_glb_materials(
            out_path,
            strip_specular=strip_specular,
            roughness_override=roughness_override,
        )

    info = inspect_glb(out_path)
    return {
        "id": model_id,
        "action": action,
        "source": src,
        "out_path": out_path,
        "cleaned": cleaned,
        "info": info,
    }


def run_recipe(recipe_path: Path, *, dry_run: bool) -> int:
    recipe = json.loads(recipe_path.read_text(encoding="utf-8"))
    base_dir = recipe_path.parent

    out_dir = (base_dir / recipe["outDir"]).resolve()
    sources_map: dict[str, Path] = {
        key: (base_dir / rel).resolve()
        for key, rel in recipe.get("sources", {}).items()
    }
    default_source_dir = (base_dir / recipe.get("sourceDir", ".")).resolve()
    default_strip = bool(recipe.get("stripSpecularExtensions", False))
    default_roughness = recipe.get("roughnessOverride", None)

    models = recipe.get("models", [])
    if not models:
        print("Recipe contains no models to process.", file=sys.stderr)
        return 1

    print(f"Recipe : {recipe_path}")
    print(f"Output : {out_dir}")
    print(f"Models : {len(models)}")
    print()

    total_bytes = 0
    total_tris = 0
    converted_count = 0
    copied_count = 0

    for entry in models:
        model_id = str(entry["id"]).strip()
        pack_key = entry.get("pack")
        if pack_key:
            if pack_key not in sources_map:
                raise KeyError(f"Model {model_id!r} references unknown pack {pack_key!r}")
            src = (sources_map[pack_key] / entry["source"]).resolve()
        else:
            src = (default_source_dir / entry["source"]).resolve()

        strip_spec = bool(entry.get("stripSpecularExtensions", default_strip))
        rough = entry.get("roughnessOverride", default_roughness)
        rough_val = float(rough) if rough is not None else None

        res = process_model(
            model_id=model_id,
            src=src,
            out_dir=out_dir,
            strip_specular=strip_spec,
            roughness_override=rough_val,
            dry_run=dry_run,
        )

        if res["action"] == "convert":
            converted_count += 1
        else:
            copied_count += 1

        if dry_run:
            print(f"  [dry-run:{res['action']:<7}] {model_id}.glb <- {entry['source']}")
        else:
            info = res["info"]
            total_bytes += info["size_bytes"]
            total_tris += info["tris"]
            sx, sy, sz = info["size"]
            clean_tag = " [matte]" if res["cleaned"] else ""
            print(
                f"  [{res['action']:<7}] {model_id + '.glb':<24} "
                f"{format_size(info['size_bytes']):>8} | "
                f"{info['tris']:>5} tris | "
                f"size {sx:4.1f}x{sy:4.1f}x{sz:4.1f} (minY={info['min_y']:+.2f}){clean_tag}"
            )

    if not dry_run:
        print(
            f"\nTotal: {len(models)} models ({converted_count} converted, {copied_count} copied) | "
            f"{format_size(total_bytes)} | {total_tris:,} tris"
        )
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Convert and curate 3D models into binary glTF 2.0 (.glb) for Stapler Engine."
    )
    parser.add_argument(
        "inputs",
        nargs="*",
        type=Path,
        help="Input 3D model files (.obj, .fbx, .gltf, .glb) in direct mode.",
    )
    parser.add_argument(
        "--recipe",
        type=Path,
        help="Path to a declarative models.recipe.json file.",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        help="Output directory (required in direct mode).",
    )
    parser.add_argument(
        "--strip-specular",
        action="store_true",
        help="Strip KHR_materials_specular and KHR_materials_ior extensions from output GLBs.",
    )
    parser.add_argument(
        "--roughness",
        type=float,
        default=None,
        help="Optional PBR roughnessFactor override (e.g. 0.85 for flat-shaded low-poly matte).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview planned conversions/copies without writing files.",
    )

    args = parser.parse_args(argv)

    if args.recipe:
        if args.inputs:
            parser.error("Do not pass positional input files when using --recipe.")
        return run_recipe(args.recipe, dry_run=args.dry_run)

    if not args.inputs:
        parser.error("Provide --recipe <file> or one or more input model files.")
    if not args.out_dir:
        parser.error("--out-dir is required when converting positional input files.")

    total_bytes = 0
    for src in args.inputs:
        model_id = slugify_stem(src)
        res = process_model(
            model_id=model_id,
            src=src.resolve(),
            out_dir=args.out_dir.resolve(),
            strip_specular=args.strip_specular,
            roughness_override=args.roughness,
            dry_run=args.dry_run,
        )
        if args.dry_run:
            print(f"  [dry-run:{res['action']:<7}] {model_id}.glb <- {src}")
        else:
            info = res["info"]
            total_bytes += info["size_bytes"]
            sx, sy, sz = info["size"]
            print(
                f"  [{res['action']:<7}] {model_id}.glb : {format_size(info['size_bytes'])} | "
                f"{info['tris']} tris | size {sx}x{sy}x{sz}"
            )

    if not args.dry_run:
        print(f"\nTotal: {format_size(total_bytes)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
