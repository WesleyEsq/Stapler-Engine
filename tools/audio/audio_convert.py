#!/usr/bin/env python3
"""
audio_convert.py — Reusable audio transcoding pipeline for Stapler Engine.

Converts raw uncompressed source audio (.wav, .flac, .aiff, etc.) into
web- and Godot-friendly compressed formats (.opus, .ogg, .mp3) matching
@stapler/engine's AudioManager fallback order (opus -> ogg -> mp3 -> wav).

Supports two modes:
  1. Declarative recipe mode (--recipe path/to/audio.recipe.json):
     Converts only the curated tracks declared in the recipe, optionally
     normalizing loudness (two-pass EBU R128) and emitting an AudioTrackSpec
     manifest JSON snippet.
  2. Direct CLI mode (positional input files + --out-dir):
     Quick ad-hoc conversion of one or more audio files.

Requires `ffmpeg` and `ffprobe` on PATH.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

SUPPORTED_FORMATS = ("opus", "ogg", "mp3")

DEFAULT_BITRATES: dict[str, str] = {
    "opus": "96k",
    "ogg": "112k",
    "mp3": "128k",
}

DEFAULT_KINDS = ("bgm", "sfx", "voice")


def require_binary(name: str) -> str:
    path = shutil.which(name)
    if not path:
        raise RuntimeError(f"Required binary {name!r} was not found on PATH.")
    return path


def slugify_stem(path: Path) -> str:
    stem = path.stem.strip().lower()
    slug = re.sub(r"[^a-z0-9]+", "_", stem).strip("_")
    return slug or "track"


def probe_audio(path: Path) -> dict[str, Any]:
    cmd = [
        "ffprobe",
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(path),
    ]
    proc = subprocess.run(cmd, check=True, capture_output=True, text=True)
    data = json.loads(proc.stdout)
    fmt = data.get("format", {})
    streams = [s for s in data.get("streams", []) if s.get("codec_type") == "audio"]
    stream = streams[0] if streams else {}
    return {
        "duration": float(fmt.get("duration", 0.0)),
        "size_bytes": int(fmt.get("size", path.stat().st_size)),
        "bit_rate": int(fmt.get("bit_rate", 0)),
        "codec": stream.get("codec_name", "unknown"),
        "sample_rate": int(stream.get("sample_rate", 0)),
        "channels": int(stream.get("channels", 0)),
    }


def measure_loudnorm(
    src: Path,
    target_i: float,
    target_tp: float,
    target_lra: float,
    pre_filters: list[str],
) -> dict[str, str]:
    """Run pass 1 of ffmpeg EBU R128 loudnorm filter and parse measured JSON."""
    filters = list(pre_filters)
    filters.append(
        f"loudnorm=I={target_i}:TP={target_tp}:LRA={target_lra}:print_format=json"
    )
    cmd = [
        "ffmpeg",
        "-hide_banner",
        "-y",
        "-i",
        str(src),
        "-vn",
        "-af",
        ",".join(filters),
        "-f",
        "null",
        "-",
    ]
    proc = subprocess.run(cmd, check=True, capture_output=True, text=True)
    # Extract the final JSON block emitted by loudnorm on stderr
    matches = re.findall(r"\{\s*\"input_i\"[\s\S]*?\}", proc.stderr)
    if not matches:
        raise RuntimeError(f"Failed to parse loudnorm pass-1 stats for {src}")
    return json.loads(matches[-1])


def build_codec_args(fmt: str, bitrate: str) -> list[str]:
    if fmt == "opus":
        # Ogg Opus (.opus), 48 kHz native Opus sample rate, VBR music-tuned
        return [
            "-c:a",
            "libopus",
            "-b:a",
            bitrate,
            "-vbr",
            "on",
            "-compression_level",
            "10",
            "-application",
            "audio",
            "-f",
            "ogg",
        ]
    if fmt == "ogg":
        return [
            "-c:a",
            "libvorbis",
            "-b:a",
            bitrate,
            "-f",
            "ogg",
        ]
    if fmt == "mp3":
        return [
            "-c:a",
            "libmp3lame",
            "-b:a",
            bitrate,
            "-f",
            "mp3",
        ]
    raise ValueError(f"Unsupported format: {fmt!r}")


def convert_track(
    *,
    track_id: str,
    src: Path,
    out_dir: Path,
    formats: list[str],
    bitrates: dict[str, str],
    normalize_lufs: float | None,
    true_peak_db: float,
    lra: float,
    trim_end_sec: float | None,
    dry_run: bool,
) -> dict[str, Any]:
    if not src.is_file():
        raise FileNotFoundError(f"Source audio file not found: {src}")

    src_info = probe_audio(src)
    pre_filters: list[str] = []
    if trim_end_sec is not None:
        if trim_end_sec <= 0:
            raise ValueError(f"trimEndSec must be > 0 for {track_id}, got {trim_end_sec}")
        pre_filters.append(f"atrim=end={trim_end_sec}")

    loudnorm_filter: str | None = None
    measured_i: str | None = None
    if normalize_lufs is not None and not dry_run:
        stats = measure_loudnorm(src, normalize_lufs, true_peak_db, lra, pre_filters)
        measured_i = stats.get("input_i")
        loudnorm_filter = (
            f"loudnorm=I={normalize_lufs}:TP={true_peak_db}:LRA={lra}"
            f":measured_I={stats['input_i']}"
            f":measured_LRA={stats['input_lra']}"
            f":measured_TP={stats['input_tp']}"
            f":measured_thresh={stats['input_thresh']}"
            f":offset={stats['target_offset']}"
            f":linear=true"
        )

    all_filters = list(pre_filters)
    if loudnorm_filter:
        all_filters.append(loudnorm_filter)

    outputs: dict[str, dict[str, Any]] = {}
    if not dry_run:
        out_dir.mkdir(parents=True, exist_ok=True)

    for fmt in formats:
        if fmt not in SUPPORTED_FORMATS:
            raise ValueError(
                f"Unsupported format {fmt!r}. Choose from: {', '.join(SUPPORTED_FORMATS)}"
            )
        bitrate = bitrates.get(fmt, DEFAULT_BITRATES[fmt])
        out_path = out_dir / f"{track_id}.{fmt}"
        codec_args = build_codec_args(fmt, bitrate)

        cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(src), "-vn"]
        if all_filters:
            cmd.extend(["-af", ",".join(all_filters)])
        cmd.extend(["-map_metadata", "-1"])
        cmd.extend(codec_args)
        cmd.append(str(out_path))

        if dry_run:
            outputs[fmt] = {
                "path": out_path,
                "bitrate": bitrate,
                "dry_run": True,
            }
        else:
            subprocess.run(cmd, check=True)
            out_info = probe_audio(out_path)
            outputs[fmt] = {
                "path": out_path,
                "bitrate": bitrate,
                "info": out_info,
            }

    return {
        "id": track_id,
        "source": src,
        "source_info": src_info,
        "measured_i": measured_i,
        "outputs": outputs,
    }


def format_size(num_bytes: int) -> str:
    if num_bytes >= 1024 * 1024:
        return f"{num_bytes / (1024 * 1024):.2f} MB"
    return f"{num_bytes / 1024:.1f} KB"


def format_duration(seconds: float) -> str:
    mins = int(seconds // 60)
    secs = int(round(seconds % 60))
    if secs == 60:
        mins += 1
        secs = 0
    return f"{mins}:{secs:02d}"


def run_recipe(recipe_path: Path, *, dry_run: bool, formats_override: list[str] | None) -> int:
    recipe = json.loads(recipe_path.read_text(encoding="utf-8"))
    base_dir = recipe_path.parent

    source_root = (base_dir / recipe.get("sourceDir", ".")).resolve()
    out_dir = (base_dir / recipe["outDir"]).resolve()
    public_prefix = recipe.get("publicUrlPrefix", "/assets/audio").rstrip("/")
    default_formats = formats_override or list(recipe.get("formats", ["opus"]))
    default_bitrates = {**DEFAULT_BITRATES, **recipe.get("bitrates", {})}
    default_lufs = recipe.get("normalizeLufs", None)
    default_tp = float(recipe.get("truePeakDb", -1.5))
    default_lra = float(recipe.get("lra", 11.0))

    tracks = recipe.get("tracks", [])
    if not tracks:
        print("Recipe contains no tracks to convert.", file=sys.stderr)
        return 1

    manifest_audio: dict[str, dict[str, str]] = {}
    total_src_bytes = 0
    total_out_bytes = 0

    print(f"Recipe : {recipe_path}")
    print(f"Output : {out_dir}")
    print(f"Formats: {', '.join(default_formats)}")
    if default_lufs is not None:
        print(f"Norm   : {default_lufs} LUFS (TP {default_tp} dB)")
    print()

    for entry in tracks:
        track_id = str(entry["id"]).strip()
        kind = str(entry.get("kind", "bgm")).strip()
        if kind not in DEFAULT_KINDS:
            raise ValueError(f"Track {track_id!r} has invalid kind {kind!r}")

        src = (source_root / entry["source"]).resolve()
        track_formats = formats_override or list(entry.get("formats", default_formats))
        track_bitrates = {**default_bitrates, **entry.get("bitrates", {})}
        track_lufs = entry.get("normalizeLufs", default_lufs)
        trim_end_sec = entry.get("trimEndSec", None)

        res = convert_track(
            track_id=track_id,
            src=src,
            out_dir=out_dir,
            formats=track_formats,
            bitrates=track_bitrates,
            normalize_lufs=float(track_lufs) if track_lufs is not None else None,
            true_peak_db=float(entry.get("truePeakDb", default_tp)),
            lra=float(entry.get("lra", default_lra)),
            trim_end_sec=float(trim_end_sec) if trim_end_sec is not None else None,
            dry_run=dry_run,
        )

        src_bytes = res["source_info"]["size_bytes"]
        total_src_bytes += src_bytes
        dur = format_duration(res["source_info"]["duration"])

        spec: dict[str, str] = {"kind": kind}
        for fmt, out in res["outputs"].items():
            spec[fmt] = f"{public_prefix}/{track_id}.{fmt}"
            if dry_run:
                print(
                    f"  [dry-run] {track_id}.{fmt:<4} <- {entry['source']} "
                    f"({format_size(src_bytes)}, {dur}, {out['bitrate']})"
                )
            else:
                out_bytes = out["info"]["size_bytes"]
                total_out_bytes += out_bytes
                pct = (1.0 - (out_bytes / max(1, src_bytes))) * 100.0
                out_dur = format_duration(out["info"]["duration"])
                norm_note = f" | in={res['measured_i']} LUFS" if res["measured_i"] else ""
                print(
                    f"  {track_id}.{fmt:<4} : {format_size(src_bytes):>9} -> "
                    f"{format_size(out_bytes):>8} (-{pct:4.1f}%) | {out_dur} | "
                    f"{out['info']['codec']} {out['info']['sample_rate']}Hz{norm_note}"
                )

        manifest_audio[track_id] = spec

    if not dry_run:
        total_pct = (1.0 - (total_out_bytes / max(1, total_src_bytes))) * 100.0
        print(
            f"\nTotal: {format_size(total_src_bytes)} -> {format_size(total_out_bytes)} "
            f"(-{total_pct:.1f}% across {len(tracks)} tracks)"
        )

        manifest_out = recipe.get("manifestOut")
        if manifest_out:
            manifest_path = (base_dir / manifest_out).resolve()
            manifest_path.parent.mkdir(parents=True, exist_ok=True)
            manifest_path.write_text(
                json.dumps({"audio": manifest_audio}, indent=2) + "\n",
                encoding="utf-8",
            )
            print(f"Wrote manifest snippet: {manifest_path}")

    return 0


def parse_formats(raw: str | None) -> list[str] | None:
    if raw is None:
        return None
    fmts = [f.strip().lower() for f in raw.split(",") if f.strip()]
    for fmt in fmts:
        if fmt not in SUPPORTED_FORMATS:
            raise argparse.ArgumentTypeError(
                f"Unsupported format {fmt!r}. Valid: {', '.join(SUPPORTED_FORMATS)}"
            )
    return fmts


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Convert raw game audio into compressed web/Godot formats (.opus, .ogg, .mp3)."
    )
    parser.add_argument(
        "inputs",
        nargs="*",
        type=Path,
        help="Input audio files (direct mode; omit when using --recipe).",
    )
    parser.add_argument(
        "--recipe",
        type=Path,
        help="Path to a declarative audio.recipe.json file.",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        help="Output directory (required in direct mode).",
    )
    parser.add_argument(
        "--formats",
        type=parse_formats,
        default=None,
        help="Comma-separated target formats (opus,ogg,mp3). Defaults to recipe or 'opus'.",
    )
    parser.add_argument(
        "--bitrate",
        type=str,
        default=None,
        help="Override target bitrate for all formats (e.g. 96k, 128k).",
    )
    parser.add_argument(
        "--normalize",
        type=float,
        default=None,
        metavar="LUFS",
        help="Enable two-pass EBU R128 loudness normalization to target LUFS (e.g. -16).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview planned conversions without invoking ffmpeg.",
    )

    args = parser.parse_args(argv)
    require_binary("ffmpeg")
    require_binary("ffprobe")

    if args.recipe:
        if args.inputs:
            parser.error("Do not pass positional input files when using --recipe.")
        return run_recipe(args.recipe, dry_run=args.dry_run, formats_override=args.formats)

    if not args.inputs:
        parser.error("Provide --recipe <file> or one or more input audio files.")
    if not args.out_dir:
        parser.error("--out-dir is required when converting positional input files.")

    formats = args.formats or ["opus"]
    bitrates = dict(DEFAULT_BITRATES)
    if args.bitrate:
        for fmt in formats:
            bitrates[fmt] = args.bitrate

    total_src = 0
    total_out = 0
    for src in args.inputs:
        track_id = slugify_stem(src)
        res = convert_track(
            track_id=track_id,
            src=src.resolve(),
            out_dir=args.out_dir.resolve(),
            formats=formats,
            bitrates=bitrates,
            normalize_lufs=args.normalize,
            true_peak_db=-1.5,
            lra=11.0,
            trim_end_sec=None,
            dry_run=args.dry_run,
        )
        src_bytes = res["source_info"]["size_bytes"]
        total_src += src_bytes
        for fmt, out in res["outputs"].items():
            if args.dry_run:
                print(f"  [dry-run] {track_id}.{fmt} <- {src} ({out['bitrate']})")
            else:
                out_bytes = out["info"]["size_bytes"]
                total_out += out_bytes
                pct = (1.0 - (out_bytes / max(1, src_bytes))) * 100.0
                print(
                    f"  {track_id}.{fmt:<4} : {format_size(src_bytes):>9} -> "
                    f"{format_size(out_bytes):>8} (-{pct:4.1f}%)"
                )

    if not args.dry_run and total_src > 0:
        pct = (1.0 - (total_out / total_src)) * 100.0
        print(f"\nTotal: {format_size(total_src)} -> {format_size(total_out)} (-{pct:.1f}%)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
