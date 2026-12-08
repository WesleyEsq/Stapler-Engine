#!/usr/bin/env python3
"""
Generates first-party, crisp proportional pixel-art TrueType fonts (.ttf)
for Fortress Meadow / Stapler Engine UI:

  - MeadowBody   (meadow_body.ttf)    — Cozy, ultra-legible mixed-case UI & dialogue font
  - MeadowDisplay (meadow_display.ttf) — Chunky, rounded-pixel header & badge font

Both fonts share a 16-unit EM grid (unitsPerEm = 1024, 1 grid unit = 64 FUnits),
include full ASCII (A-Z, a-z, 0-9, punctuation), Spanish accented Latin, and
UI symbols (· — ← → ↑ ↓ ▸ ▶ ◀ × •), and trace exact non-overlapping rectilinear
contours so FreeType/Skia render every glyph cleanly without edge artifacts.

Usage:
    python3 tools/ui/gen_meadow_fonts.py
"""

from __future__ import annotations

import struct
from pathlib import Path
from typing import Sequence

UNITS_PER_EM = 1024
PX = 64  # 16 grid units = 1024 FUnits

# Vertical layout in grid units (baseline = 0, Y points up):
#   descender: -3..0, x-height: 0..8/9, cap-height: 0..11/12, ascender: 13
ASCENDER_PX = 13
DESCENDER_PX = -3
LINE_GAP_PX = 2


# ---------------------------------------------------------------------------
# Rectilinear contour tracer (Y-up; CW outer, CCW holes)
# ---------------------------------------------------------------------------

def trace_bitmap_contours(rows_top_down: Sequence[str], baseline_from_bottom: int) -> list[list[tuple[int, int]]]:
    """
    Converts an ASCII bitmap ('#' = filled, '.' = empty) into minimal rectilinear
    TrueType contours in grid units relative to baseline (y=0).
    """
    h = len(rows_top_down)
    w = max((len(r) for r in rows_top_down), default=0)
    filled: set[tuple[int, int]] = set()
    for row_idx, line in enumerate(rows_top_down):
        y = (h - 1 - row_idx) - baseline_from_bottom
        for x, ch in enumerate(line):
            if ch == "#":
                filled.add((x, y))

    if not filled:
        return []

    # Directed boundary edges around filled cells (filled cell always on right).
    outgoing: dict[tuple[int, int], list[tuple[int, int]]] = {}

    def add_edge(p0: tuple[int, int], p1: tuple[int, int]) -> None:
        outgoing.setdefault(p0, []).append(p1)

    for x, y in filled:
        if (x, y + 1) not in filled:
            add_edge((x, y + 1), (x + 1, y + 1))  # top: right
        if (x + 1, y) not in filled:
            add_edge((x + 1, y + 1), (x + 1, y))  # right: down
        if (x, y - 1) not in filled:
            add_edge((x + 1, y), (x, y))          # bottom: left
        if (x - 1, y) not in filled:
            add_edge((x, y), (x, y + 1))          # left: up

    contours: list[list[tuple[int, int]]] = []

    while outgoing:
        start = min(outgoing.keys())
        curr = start
        nxt = outgoing[curr].pop(0)
        if not outgoing[curr]:
            del outgoing[curr]

        pts = [curr]
        prev_dir = (nxt[0] - curr[0], nxt[1] - curr[1])
        curr = nxt

        while curr != start:
            pts.append(curr)
            cands = outgoing.get(curr, [])
            if len(cands) == 1:
                nxt = cands.pop(0)
                del outgoing[curr]
            else:
                # Diagonal touch: prefer rightmost turn (dx, dy) -> (dy, -dx)
                right_turn = (prev_dir[1], -prev_dir[0])
                chosen_idx = 0
                for idx, cand in enumerate(cands):
                    d = (cand[0] - curr[0], cand[1] - curr[1])
                    if d == right_turn:
                        chosen_idx = idx
                        break
                nxt = cands.pop(chosen_idx)
                if not cands:
                    del outgoing[curr]
            prev_dir = (nxt[0] - curr[0], nxt[1] - curr[1])
            curr = nxt

        # Remove collinear intermediate vertices
        simplified: list[tuple[int, int]] = []
        n = len(pts)
        for i in range(n):
            p_prev = pts[(i - 1) % n]
            p_curr = pts[i]
            p_next = pts[(i + 1) % n]
            dx1 = p_curr[0] - p_prev[0]
            dy1 = p_curr[1] - p_prev[1]
            dx2 = p_next[0] - p_curr[0]
            dy2 = p_next[1] - p_curr[1]
            if dx1 * dy2 - dy1 * dx2 != 0:
                simplified.append(p_curr)
        if len(simplified) >= 3:
            contours.append(simplified)

    return contours


# ---------------------------------------------------------------------------
# Glyph Bitmaps — MeadowBody (16px EM: cap=11, x=8, descender=-3)
# Clean 2px stems where clarity demands, crisp open counters, unmistakable G/N/1/I/l/0/O
# ---------------------------------------------------------------------------

# Row template note:
# Every glyph is specified top-down with `baseline` rows from the bottom (default 3
# if descenders exist, or 0 if specified explicitly via (rows, baseline, advance)).
# Let's standardize ALL glyphs in a 15-row box: rows 0..11 above baseline, rows 12..14 below baseline!
# Row index:
#   0  = y=+11 (accents / tall ascenders)
#   1  = y=+10 (cap top / ascender top)
#   ...
#   4  = y=+7  (x-height top)
#   ...
#   11 = y=0   (baseline)
#   12 = y=-1  (descender)
#   13 = y=-2
#   14 = y=-3  (bottom of descenders)

def pad_glyph(rows: list[str], baseline: int = 3) -> tuple[list[str], int]:
    """Pads a compact glyph defined from cap-top/x-top to standard baseline."""
    return rows, baseline


BODY_GLYPHS: dict[str, tuple[list[str], int, int]] = {}


def g_body(ch: str, rows: list[str], adv: int | None = None, baseline: int = 0) -> None:
    w = max((len(r) for r in rows), default=0)
    BODY_GLYPHS[ch] = (rows, baseline, adv if adv is not None else (w + 1))


# Space
BODY_GLYPHS[" "] = ([], 0, 4)
BODY_GLYPHS["\u00a0"] = ([], 0, 4)

# --- Uppercase A-Z (10px tall, y=0..9, baseline=0; crisp 2px stems, unmistakable forms) ---
g_body("A", [
    "..###..",
    ".##.##.",
    "##...##",
    "##...##",
    "#######",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
])
g_body("B", [
    "######.",
    "##...##",
    "##...##",
    "##...##",
    "######.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "######.",
])
g_body("C", [
    ".#####.",
    "##...##",
    "##.....",
    "##.....",
    "##.....",
    "##.....",
    "##.....",
    "##.....",
    "##...##",
    ".#####.",
])
g_body("D", [
    "#####..",
    "##..##.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##..##.",
    "#####..",
])
g_body("E", [
    "######",
    "##....",
    "##....",
    "##....",
    "#####.",
    "##....",
    "##....",
    "##....",
    "##....",
    "######",
])
g_body("F", [
    "######",
    "##....",
    "##....",
    "##....",
    "#####.",
    "##....",
    "##....",
    "##....",
    "##....",
    "##....",
])
g_body("G", [
    ".#####.",
    "##...##",
    "##.....",
    "##.....",
    "##..###",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    ".######",
])
g_body("H", [
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "#######",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
])
g_body("I", [
    "######",
    "..##..",
    "..##..",
    "..##..",
    "..##..",
    "..##..",
    "..##..",
    "..##..",
    "..##..",
    "######",
], adv=7)
g_body("J", [
    "..#####",
    ".....##",
    ".....##",
    ".....##",
    ".....##",
    ".....##",
    "##...##",
    "##...##",
    "##...##",
    ".#####.",
])
g_body("K", [
    "##...##",
    "##..##.",
    "##.##..",
    "####...",
    "###....",
    "####...",
    "##.##..",
    "##..##.",
    "##...##",
    "##...##",
])
g_body("L", [
    "##....",
    "##....",
    "##....",
    "##....",
    "##....",
    "##....",
    "##....",
    "##....",
    "##....",
    "######",
])
g_body("M", [
    "##.....##",
    "###...###",
    "####.####",
    "##.###.##",
    "##..#..##",
    "##.....##",
    "##.....##",
    "##.....##",
    "##.....##",
    "##.....##",
])
g_body("N", [
    "##....##",
    "###...##",
    "####..##",
    "##.##.##",
    "##.##.##",
    "##..####",
    "##...###",
    "##....##",
    "##....##",
    "##....##",
])
g_body("O", [
    ".#####.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    ".#####.",
])
g_body("P", [
    "######.",
    "##...##",
    "##...##",
    "##...##",
    "######.",
    "##.....",
    "##.....",
    "##.....",
    "##.....",
    "##.....",
])
g_body("Q", [
    ".#####.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##.#.##",
    "##..###",
    ".#####.",
    ".....##",
], baseline=0)
g_body("R", [
    "######.",
    "##...##",
    "##...##",
    "##...##",
    "######.",
    "####...",
    "##.##..",
    "##..##.",
    "##...##",
    "##...##",
])
g_body("S", [
    ".#####.",
    "##...##",
    "##.....",
    "###....",
    ".#####.",
    "...###.",
    ".....##",
    "##...##",
    "##...##",
    ".#####.",
])
g_body("T", [
    "########",
    "...##...",
    "...##...",
    "...##...",
    "...##...",
    "...##...",
    "...##...",
    "...##...",
    "...##...",
    "...##...",
], adv=9)
g_body("U", [
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    ".#####.",
])
g_body("V", [
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    ".##.##.",
    ".##.##.",
    "..###..",
    "...#...",
])
g_body("W", [
    "##.....##",
    "##.....##",
    "##.....##",
    "##.....##",
    "##..#..##",
    "##.###.##",
    "##.###.##",
    "####.####",
    "###...###",
    "##.....##",
])
g_body("X", [
    "##...##",
    "##...##",
    ".##.##.",
    "..###..",
    "...#...",
    "..###..",
    ".##.##.",
    "##...##",
    "##...##",
    "##...##",
])
g_body("Y", [
    "##...##",
    "##...##",
    "##...##",
    ".##.##.",
    "..###..",
    "...##..",
    "...##..",
    "...##..",
    "...##..",
    "...##..",
], adv=8)
g_body("Z", [
    "#######",
    ".....##",
    "....##.",
    "...##..",
    "..##...",
    ".##....",
    "##.....",
    "##.....",
    "##.....",
    "#######",
])

# --- Lowercase a-z (x-height = 7, ascenders = 10, descenders = -3) ---
g_body("a", [
    ".#####.",
    ".....##",
    ".######",
    "##...##",
    "##...##",
    "##..###",
    ".###.##",
])
g_body("b", [
    "##.....",
    "##.....",
    "##.....",
    "######.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "######.",
])
g_body("c", [
    ".#####.",
    "##...##",
    "##.....",
    "##.....",
    "##.....",
    "##...##",
    ".#####.",
])
g_body("d", [
    ".....##",
    ".....##",
    ".....##",
    ".######",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    ".######",
])
g_body("e", [
    ".#####.",
    "##...##",
    "#######",
    "##.....",
    "##.....",
    "##...##",
    ".#####.",
])
g_body("f", [
    "..####",
    ".##...",
    ".##...",
    "#####.",
    ".##...",
    ".##...",
    ".##...",
    ".##...",
    ".##...",
    ".##...",
], adv=6)
g_body("g", [
    ".######",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    ".######",
    ".....##",
    ".....##",
    "##...##",
    ".#####.",
], baseline=3)
g_body("h", [
    "##.....",
    "##.....",
    "##.....",
    "######.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
])
g_body("i", [
    "##",
    "##",
    "..",
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
], adv=3)
g_body("j", [
    "...##",
    "...##",
    ".....",
    "...##",
    "...##",
    "...##",
    "...##",
    "...##",
    "...##",
    "...##",
    "##.##",
    "##.##",
    ".###.",
], adv=6, baseline=3)
g_body("k", [
    "##....",
    "##....",
    "##....",
    "##..##",
    "##.##.",
    "####..",
    "###...",
    "####..",
    "##.##.",
    "##..##",
])
g_body("l", [
    "##.",
    "##.",
    "##.",
    "##.",
    "##.",
    "##.",
    "##.",
    "##.",
    "##.",
    ".##",
], adv=4)
g_body("m", [
    "###.###.",
    "##.##.##",
    "##.##.##",
    "##.##.##",
    "##.##.##",
    "##.##.##",
    "##.##.##",
])
g_body("n", [
    "######.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
])
g_body("o", [
    ".#####.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    ".#####.",
])
g_body("p", [
    "######.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "######.",
    "##.....",
    "##.....",
    "##.....",
], baseline=3)
g_body("q", [
    ".######",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    ".######",
    ".....##",
    ".....##",
    ".....##",
], baseline=3)
g_body("r", [
    "##.##",
    "###..",
    "##...",
    "##...",
    "##...",
    "##...",
    "##...",
], adv=6)
g_body("s", [
    ".#####.",
    "##...##",
    "###....",
    ".#####.",
    "....###",
    "##...##",
    ".#####.",
])
g_body("t", [
    ".##...",
    ".##...",
    "#####.",
    ".##...",
    ".##...",
    ".##...",
    ".##...",
    ".##...",
    ".##.##",
    "..###.",
], adv=6)
g_body("u", [
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    "##..###",
    ".###.##",
])
g_body("v", [
    "##...##",
    "##...##",
    "##...##",
    ".##.##.",
    ".##.##.",
    "..###..",
    "...#...",
])
g_body("w", [
    "##.....##",
    "##.....##",
    "##..#..##",
    "##.###.##",
    "##.###.##",
    ".###.###.",
    ".##...##.",
])
g_body("x", [
    "##...##",
    ".##.##.",
    "..###..",
    "...#...",
    "..###..",
    ".##.##.",
    "##...##",
])
g_body("y", [
    "##...##",
    "##...##",
    "##...##",
    ".##.##.",
    "..###..",
    "...##..",
    "...##..",
    "..##...",
    ".##....",
    "##.....",
], baseline=3)
g_body("z", [
    "######",
    "....##",
    "...##.",
    "..##..",
    ".##...",
    "##....",
    "######",
])

# --- Tabular Digits 0-9 (all advance=8 so clocks/gold align crisply!) ---
g_body("0", [
    ".####.",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
    ".####.",
], adv=8)
g_body("1", [
    "...###.",
    "..####.",
    ".##.##.",
    "....##.",
    "....##.",
    "....##.",
    "....##.",
    "....##.",
    "....##.",
    ".######",
], adv=8)
g_body("2", [
    ".#####.",
    "##...##",
    ".....##",
    "....##.",
    "...##..",
    "..##...",
    ".##....",
    "##.....",
    "##.....",
    "#######",
], adv=8)
g_body("3", [
    ".#####.",
    "##...##",
    ".....##",
    "....##.",
    "..####.",
    "....###",
    ".....##",
    ".....##",
    "##...##",
    ".#####.",
], adv=8)
g_body("4", [
    "....###",
    "...####",
    "..##.##",
    ".##..##",
    "##...##",
    "#######",
    ".....##",
    ".....##",
    ".....##",
    ".....##",
], adv=8)
g_body("5", [
    "#######",
    "##.....",
    "##.....",
    "######.",
    ".....##",
    ".....##",
    ".....##",
    ".....##",
    "##...##",
    ".#####.",
], adv=8)
g_body("6", [
    "..####.",
    ".##....",
    "##.....",
    "##.....",
    "######.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    ".#####.",
], adv=8)
g_body("7", [
    "#######",
    "##...##",
    "....##.",
    "....##.",
    "...##..",
    "...##..",
    "..##...",
    "..##...",
    "..##...",
    "..##...",
], adv=8)
g_body("8", [
    ".#####.",
    "##...##",
    "##...##",
    "##...##",
    ".#####.",
    "##...##",
    "##...##",
    "##...##",
    "##...##",
    ".#####.",
], adv=8)
g_body("9", [
    ".#####.",
    "##...##",
    "##...##",
    "##...##",
    ".######",
    ".....##",
    ".....##",
    "....##.",
    ".####..",
    "###....",
], adv=8)

# --- Punctuation & UI Symbols ---
g_body(".", [
    "##",
    "##",
], adv=4)
g_body(",", [
    ".##",
    ".##",
    ".##",
    "##.",
], adv=4, baseline=2)
g_body(":", [
    "##",
    "##",
    "..",
    "..",
    "##",
    "##",
], adv=4)
g_body(";", [
    ".##",
    ".##",
    "...",
    "...",
    ".##",
    ".##",
    "##.",
], adv=4, baseline=1)
g_body("!", [
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
    "..",
    "..",
    "##",
    "##",
], adv=4)
g_body("¡", [
    "##",
    "##",
    "..",
    "..",
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
], adv=4, baseline=2)
g_body("?", [
    ".#####.",
    "##...##",
    ".....##",
    "....##.",
    "...##..",
    "...##..",
    ".......",
    ".......",
    "...##..",
    "...##..",
])
g_body("¿", [
    "...##..",
    "...##..",
    ".......",
    ".......",
    "...##..",
    "..##...",
    ".##....",
    "##.....",
    "##...##",
    ".#####.",
], baseline=2)
g_body("'", [
    "##",
    "##",
    "#.",
    "..",
    "..",
    "..",
    "..",
    "..",
    "..",
    "..",
], adv=4)
g_body('"', [
    "##.##",
    "##.##",
    "#..#.",
    ".....",
    ".....",
    ".....",
    ".....",
    ".....",
    ".....",
    ".....",
], adv=6)
g_body("(", [
    "..##",
    ".##.",
    "##..",
    "##..",
    "##..",
    "##..",
    "##..",
    "##..",
    ".##.",
    "..##",
], adv=5)
g_body(")", [
    "##..",
    ".##.",
    "..##",
    "..##",
    "..##",
    "..##",
    "..##",
    "..##",
    ".##.",
    "##..",
], adv=5)
g_body("[", [
    "####",
    "##..",
    "##..",
    "##..",
    "##..",
    "##..",
    "##..",
    "##..",
    "##..",
    "####",
], adv=5)
g_body("]", [
    "####",
    "..##",
    "..##",
    "..##",
    "..##",
    "..##",
    "..##",
    "..##",
    "..##",
    "####",
], adv=5)
g_body("-", [
    ".....",
    ".....",
    ".....",
    ".....",
    "#####",
    "#####",
    ".....",
    ".....",
    ".....",
    ".....",
], adv=6)
g_body("–", [
    "......",
    "......",
    "......",
    "......",
    "######",
    "######",
    "......",
    "......",
    "......",
    "......",
], adv=7)
g_body("—", [
    "........",
    "........",
    "........",
    "........",
    "########",
    "########",
    "........",
    "........",
    "........",
    "........",
], adv=9)
g_body("_", [
    ".......",
    "#######",
    "#######",
], adv=8, baseline=2)
g_body("+", [
    "......",
    "......",
    "..##..",
    "..##..",
    "######",
    "######",
    "..##..",
    "..##..",
    "......",
    "......",
], adv=7)
g_body("=", [
    "......",
    "......",
    "######",
    "######",
    "......",
    "######",
    "######",
    "......",
    "......",
    "......",
], adv=7)
g_body("/", [
    "....##",
    "....##",
    "...##.",
    "...##.",
    "..##..",
    "..##..",
    ".##...",
    ".##...",
    "##....",
    "##....",
], adv=7)
g_body("\\", [
    "##....",
    "##....",
    ".##...",
    ".##...",
    "..##..",
    "..##..",
    "...##.",
    "...##.",
    "....##",
    "....##",
], adv=7)
g_body("%", [
    "##...##",
    "##..##.",
    "....##.",
    "...##..",
    "..##...",
    ".##..##",
    "##...##",
    ".......",
    ".......",
    ".......",
], adv=8)
g_body("|", [
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
], adv=4, baseline=1)
g_body("~", [
    ".......",
    ".......",
    ".##.##.",
    "##...##",
    ".......",
    ".......",
    ".......",
    ".......",
], adv=8)
g_body("{", [
    "..###",
    ".##..",
    ".##..",
    ".##..",
    "##...",
    ".##..",
    ".##..",
    ".##..",
    "..###",
], adv=6)
g_body("}", [
    "###..",
    "..##.",
    "..##.",
    "..##.",
    "...##",
    "..##.",
    "..##.",
    "..##.",
    "###..",
], adv=6)
g_body("@", [
    ".#####.",
    "##...##",
    "##.####",
    "##.#.##",
    "##.#.##",
    "##.####",
    "##.....",
    "##...##",
    ".#####.",
], adv=8)
g_body("*", [
    "..#..",
    "#####",
    ".###.",
    "##.##",
    ".....",
    ".....",
    ".....",
    ".....",
    ".....",
    ".....",
], adv=6)
g_body("×", [
    ".......",
    ".......",
    "##...##",
    ".##.##.",
    "..###..",
    ".##.##.",
    "##...##",
    ".......",
    ".......",
], adv=8)
g_body("·", [
    "..",
    "..",
    "..",
    "..",
    "##",
    "##",
    "..",
    "..",
    "..",
    "..",
], adv=4)
g_body("•", [
    "...",
    "...",
    "###",
    "###",
    "###",
    "...",
    "...",
    "...",
    "...",
], adv=5)
g_body("&", [
    ".####..",
    "##..##.",
    "##..##.",
    ".####..",
    "##.###.",
    "##..##.",
    "##..##.",
    "##..##.",
    ".###.##",
], adv=8)
g_body("#", [
    ".##.##.",
    ".##.##.",
    "#######",
    ".##.##.",
    "#######",
    ".##.##.",
    ".##.##.",
], adv=8)
g_body("$", [
    "...##...",
    ".######.",
    "##.##...",
    "##.##...",
    ".#####..",
    "...##.##",
    "...##.##",
    ".######.",
    "...##...",
], adv=9)
g_body("<", [
    "....##",
    "...##.",
    "..##..",
    ".##...",
    "##....",
    ".##...",
    "..##..",
    "...##.",
    "....##",
], adv=7)
g_body(">", [
    "##....",
    ".##...",
    "..##..",
    "...##.",
    "....##",
    "...##.",
    "..##..",
    ".##...",
    "##....",
], adv=7)
g_body("←", [
    ".......",
    "..##...",
    ".##....",
    "#######",
    "#######",
    ".##....",
    "..##...",
    ".......",
], adv=8)
g_body("→", [
    ".......",
    "...##..",
    "....##.",
    "#######",
    "#######",
    "....##.",
    "...##..",
    ".......",
], adv=8)
g_body("▶", [
    "##.....",
    "###....",
    "####...",
    "#####..",
    "######.",
    "#####..",
    "####...",
    "###....",
    "##.....",
], adv=8)
g_body("◀", [
    ".....##",
    "....###",
    "...####",
    "..#####",
    ".######",
    "..#####",
    "...####",
    "....###",
    ".....##",
], adv=8)
g_body("▸", [
    "##...",
    "###..",
    "####.",
    "#####",
    "####.",
    "###..",
    "##...",
], adv=6)
g_body("▾", [
    ".......",
    ".......",
    "#######",
    ".#####.",
    "..###..",
    "...#...",
    ".......",
], adv=8)
g_body("▲", [
    ".......",
    "...#...",
    "..###..",
    ".#####.",
    "#######",
    ".......",
    ".......",
], adv=8)
g_body("▼", [
    ".......",
    ".......",
    "#######",
    ".#####.",
    "..###..",
    "...#...",
    ".......",
], adv=8)
g_body("↑", [
    "...#...",
    "..###..",
    ".#####.",
    "...#...",
    "...#...",
    "...#...",
    "...#...",
], adv=8)
g_body("↓", [
    "...#...",
    "...#...",
    "...#...",
    "...#...",
    ".#####.",
    "..###..",
    "...#...",
], adv=8)
g_body("…", [
    "##.##.##",
    "##.##.##",
], adv=9)
BODY_GLYPHS["’"] = BODY_GLYPHS["'"]
BODY_GLYPHS["‘"] = BODY_GLYPHS["'"]
BODY_GLYPHS["”"] = BODY_GLYPHS['"']
BODY_GLYPHS["“"] = BODY_GLYPHS['"']

# --- Spanish accented Latin support ---
def with_acute(base_ch: str, offset_x: int = 2) -> tuple[list[str], int, int]:
    rows, base, adv = BODY_GLYPHS[base_ch]
    w = max((len(r) for r in rows), default=6)
    accent_rows = [
        "." * offset_x + ".##" + "." * max(0, w - offset_x - 3),
        "." * offset_x + "##." + "." * max(0, w - offset_x - 3),
        "." * w,
    ]
    return accent_rows + rows, base, adv


def with_tilde(base_ch: str, offset_x: int = 1) -> tuple[list[str], int, int]:
    rows, base, adv = BODY_GLYPHS[base_ch]
    w = max((len(r) for r in rows), default=6)
    accent_rows = [
        "." * offset_x + ".##.##" + "." * max(0, w - offset_x - 6),
        "." * offset_x + "##..##" + "." * max(0, w - offset_x - 6),
        "." * w,
    ]
    return accent_rows + rows, base, adv


def with_umlaut(base_ch: str, offset_x: int = 1) -> tuple[list[str], int, int]:
    rows, base, adv = BODY_GLYPHS[base_ch]
    w = max((len(r) for r in rows), default=6)
    accent_rows = [
        "." * offset_x + "##..##" + "." * max(0, w - offset_x - 6),
        "." * offset_x + "##..##" + "." * max(0, w - offset_x - 6),
        "." * w,
    ]
    return accent_rows + rows, base, adv


for src, dst, ox in [("a", "á", 2), ("e", "é", 2), ("i", "í", 0), ("o", "ó", 2), ("u", "ú", 2),
                     ("A", "Á", 2), ("E", "É", 2), ("I", "Í", 1), ("O", "Ó", 2), ("U", "Ú", 2)]:
    if src == "i":
        BODY_GLYPHS[dst] = ([
            ".##",
            "##.",
            "...",
            "##.",
            "##.",
            "##.",
            "##.",
            "##.",
            "##.",
            "##.",
        ], 0, 4)
    else:
        BODY_GLYPHS[dst] = with_acute(src, ox)

BODY_GLYPHS["ñ"] = with_tilde("n", 0)
BODY_GLYPHS["Ñ"] = with_tilde("N", 1)
BODY_GLYPHS["ü"] = with_umlaut("u", 0)
BODY_GLYPHS["Ü"] = with_umlaut("U", 0)

# .notdef fallback box
BODY_GLYPHS["\0"] = ([
    "######",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
    "##..##",
    "######",
], 0, 8)


# ---------------------------------------------------------------------------
# MeadowDisplay — Chunky Cozy Display Font (wider / bolder headers & tags)
# Derived cleanly by widening horizontal strokes by +1px on MeadowBody
# for warm, heavy title/header presence while staying 100% crisp and readable!
# ---------------------------------------------------------------------------

def bolden_rows(rows: list[str]) -> list[str]:
    """Thickens horizontal strokes by +1px only when at least 2 empty cells follow,
    preserving 1px internal counters (like in 'm', 'w', 'M', 'W')."""
    if not rows:
        return []
    out: list[str] = []
    for line in rows:
        padded = line + ".."
        new_chars = list(line) + ["."]
        for i in range(len(line)):
            if padded[i] == "#" and padded[i + 1] == "." and padded[i + 2] == ".":
                new_chars[i + 1] = "#"
        out.append("".join(new_chars).rstrip(".") or ".")
    # Ensure equal row lengths in the glyph
    max_w = max((len(r) for r in out), default=0)
    return [r.ljust(max_w, ".") for r in out]


DISPLAY_GLYPHS: dict[str, tuple[list[str], int, int]] = {}
for ch, (rows, base, adv) in BODY_GLYPHS.items():
    if ch in (" ", "\u00a0"):
        DISPLAY_GLYPHS[ch] = ([], 0, adv + 1)
    elif ch in ("i", "l", "!", ".", ",", ":", ";", "'", "’", "‘", "|", "·"):
        DISPLAY_GLYPHS[ch] = (rows, base, adv + (0 if ch == "i" else 1))
    else:
        b_rows = bolden_rows(rows)
        old_w = max((len(r) for r in rows), default=0)
        new_w = max((len(r) for r in b_rows), default=0)
        DISPLAY_GLYPHS[ch] = (b_rows, base, adv + max(1, new_w - old_w))


# ---------------------------------------------------------------------------
# Minimal Pure-Python SFNT / TTF Compiler
# ---------------------------------------------------------------------------

def pad4(data: bytes) -> bytes:
    rem = len(data) % 4
    return data if rem == 0 else data + b"\x00" * (4 - rem)


def checksum(data: bytes) -> int:
    padded = pad4(data)
    total = 0
    for i in range(0, len(padded), 4):
        (val,) = struct.unpack(">I", padded[i:i + 4])
        total = (total + val) & 0xFFFFFFFF
    return total


def encode_glyph_glyf(contours: list[list[tuple[int, int]]]) -> tuple[bytes, tuple[int, int, int, int]]:
    if not contours:
        return b"", (0, 0, 0, 0)

    all_pts = [pt for c in contours for pt in c]
    xs = [p[0] * PX for p in all_pts]
    ys = [p[1] * PX for p in all_pts]
    xmin, xmax = min(xs), max(xs)
    ymin, ymax = min(ys), max(ys)

    end_pts: list[int] = []
    idx = 0
    for c in contours:
        idx += len(c)
        end_pts.append(idx - 1)

    header = struct.pack(">hhhhh", len(contours), xmin, ymin, xmax, ymax)
    end_pts_bytes = struct.pack(f">{len(end_pts)}H", *end_pts)
    instr_len = struct.pack(">H", 0)

    # All points on-curve (flag = 1)
    n_pts = len(all_pts)
    flags = bytes([1] * n_pts)

    x_coords = bytearray()
    y_coords = bytearray()
    prev_x = 0
    prev_y = 0
    for pt in all_pts:
        px = pt[0] * PX
        py = pt[1] * PX
        x_coords.extend(struct.pack(">h", px - prev_x))
        y_coords.extend(struct.pack(">h", py - prev_y))
        prev_x = px
        prev_y = py

    raw = header + end_pts_bytes + instr_len + flags + bytes(x_coords) + bytes(y_coords)
    if len(raw) % 2 == 1:
        raw += b"\x00"
    return raw, (xmin, ymin, xmax, ymax)


def build_cmap(char_to_gid: dict[int, int]) -> bytes:
    """Builds Format 4 cmap subtable shared by Unicode (0,3) and Windows (3,1)."""
    codes = sorted(char_to_gid.keys())
    # Group contiguous codes whose gids increment by 1 into segments, or use idRangeOffset=0 / delta
    segments: list[tuple[int, int, int]] = []  # (start, end, delta)
    for code in codes:
        gid = char_to_gid[code]
        if segments:
            s0, e0, d0 = segments[-1]
            if code == e0 + 1 and ((code + d0) & 0xFFFF) == gid:
                segments[-1] = (s0, code, d0)
                continue
        segments.append((code, code, (gid - code) & 0xFFFF))

    segments.append((0xFFFF, 0xFFFF, 1))
    seg_count = len(segments)
    seg_count_x2 = seg_count * 2
    search_range = 2 * (1 << (seg_count.bit_length() - 1))
    entry_selector = (search_range // 2).bit_length() - 1
    range_shift = seg_count_x2 - search_range

    end_codes = struct.pack(f">{seg_count}H", *(s[1] for s in segments))
    reserved = struct.pack(">H", 0)
    start_codes = struct.pack(f">{seg_count}H", *(s[0] for s in segments))
    id_deltas = struct.pack(f">{seg_count}H", *(s[2] for s in segments))
    id_range_offsets = struct.pack(f">{seg_count}H", *([0] * seg_count))

    subtable_body = (
        struct.pack(">HHHH", seg_count_x2, search_range, entry_selector, range_shift)
        + end_codes
        + reserved
        + start_codes
        + id_deltas
        + id_range_offsets
    )
    subtable = struct.pack(">HHH", 4, 6 + len(subtable_body), 0) + subtable_body

    # Two encoding records pointing to the same subtable
    header = struct.pack(">HH", 0, 2)
    offset = 4 + 2 * 8
    rec1 = struct.pack(">HHI", 0, 3, offset)
    rec2 = struct.pack(">HHI", 3, 1, offset)
    return header + rec1 + rec2 + subtable


def build_name_table(family: str, subfamily: str, ps_name: str, version_str: str) -> bytes:
    records_data = [
        (1, family),
        (2, subfamily),
        (3, f"{ps_name};{version_str}"),
        (4, f"{family} {subfamily}"),
        (5, version_str),
        (6, ps_name),
        (16, family),
        (17, subfamily),
    ]
    entries = []
    storage = bytearray()
    for name_id, text in records_data:
        encoded = text.encode("utf-16-be")
        entries.append((3, 1, 0x0409, name_id, len(encoded), len(storage)))
        storage.extend(encoded)

    header = struct.pack(">HHH", 0, len(entries), 6 + len(entries) * 12)
    recs = b"".join(struct.pack(">HHHHHH", *e) for e in entries)
    return header + recs + bytes(storage)


def compile_ttf(
    glyph_map: dict[str, tuple[list[str], int, int]],
    family: str,
    subfamily: str,
    ps_name: str,
    weight_class: int,
    out_path: Path,
) -> None:
    glyph_order = ["\0"] + [ch for ch in sorted(glyph_map.keys()) if ch != "\0"]
    gid_map = {ch: idx for idx, ch in enumerate(glyph_order)}

    glyf_chunks: list[bytes] = []
    loca_offsets: list[int] = [0]
    hmtx_entries: list[tuple[int, int]] = []
    bboxes: list[tuple[int, int, int, int]] = []
    max_points = 0
    max_contours = 0

    for ch in glyph_order:
        rows, base, adv_px = glyph_map[ch]
        contours = trace_bitmap_contours(rows, base)
        raw_g, bbox = encode_glyph_glyf(contours)
        glyf_chunks.append(raw_g)
        loca_offsets.append(loca_offsets[-1] + len(raw_g))
        hmtx_entries.append((adv_px * PX, bbox[0] if raw_g else 0))
        if raw_g:
            bboxes.append(bbox)
            max_points = max(max_points, sum(len(c) for c in contours))
            max_contours = max(max_contours, len(contours))

    glyf_bytes = b"".join(glyf_chunks)
    if len(glyf_bytes) == 0:
        glyf_bytes = b"\x00\x00"
    loca_bytes = struct.pack(f">{len(loca_offsets)}I", *loca_offsets)
    hmtx_bytes = b"".join(struct.pack(">Hh", adv, lsb) for adv, lsb in hmtx_entries)

    g_xmin = min((b[0] for b in bboxes), default=0)
    g_ymin = min((b[1] for b in bboxes), default=0)
    g_xmax = max((b[2] for b in bboxes), default=UNITS_PER_EM)
    g_ymax = max((b[3] for b in bboxes), default=UNITS_PER_EM)

    asc = ASCENDER_PX * PX
    desc = DESCENDER_PX * PX
    gap = LINE_GAP_PX * PX
    max_adv = max((a for a, _ in hmtx_entries), default=UNITS_PER_EM)
    min_lsb = min((lsb for _, lsb in hmtx_entries), default=0)
    min_rsb = min((adv - (bbox[2] if glyf_chunks[i] else 0) for i, (adv, _) in enumerate(hmtx_entries)), default=0)
    # Wait: use exact bbox per glyph
    rsbs = []
    extents = []
    for ch, (adv, _) in zip(glyph_order, hmtx_entries):
        rows, base, _ = glyph_map[ch]
        contours = trace_bitmap_contours(rows, base)
        if contours:
            xs = [p[0] * PX for c in contours for p in c]
            rsbs.append(adv - max(xs))
            extents.append(max(xs))
    min_rsb = min(rsbs, default=0)
    max_extent = max(extents, default=max_adv)

    head_bytes = struct.pack(
        ">IIIIHHQQhhhhHHhhh",
        0x00010000,   # version
        0x00010000,   # fontRevision
        0,            # checkSumAdjustment placeholder
        0x5F0F3CF5,   # magicNumber
        0x000B,       # flags: baseline y=0, lsb x=0, integer ppem
        UNITS_PER_EM,
        0, 0,         # created, modified (8 bytes each)
        g_xmin, g_ymin, g_xmax, g_ymax,
        1 if weight_class >= 700 else 0,  # macStyle
        8,            # lowestRecPPEM
        2,            # fontDirectionHint
        1,            # indexToLocFormat = long
        0,            # glyphDataFormat
    )

    hhea_bytes = struct.pack(
        ">IhhhHhhhhhhhhhhhH",
        0x00010000,
        asc, desc, gap,
        max_adv,
        min_lsb,
        min_rsb,
        max_extent,
        1, 0, 0,      # caretSlopeRise, Run, Offset
        0, 0, 0, 0,   # reserved
        0,            # metricDataFormat
        len(glyph_order),
    )

    maxp_bytes = struct.pack(
        ">IHHHHHHHHHHHHHH",
        0x00010000,
        len(glyph_order),
        max_points,
        max_contours,
        0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0,
    )

    char_to_gid = {ord(ch): gid_map[ch] for ch in glyph_order if ch != "\0"}
    first_cp = min(char_to_gid.keys())
    last_cp = max(char_to_gid.keys())
    avg_w = round(sum(a for a, _ in hmtx_entries) / max(1, len(hmtx_entries)))

    os2_bytes = struct.pack(
        ">HhHHHhhhhhhhhhhh10sIIII4sHHHhhhHHIIhhHHH",
        4,                  # version
        avg_w,
        weight_class,
        5,                  # usWidthClass (Medium)
        0,                  # fsType (installable)
        6 * PX, 6 * PX, 0, 4 * PX,   # ySubscript
        6 * PX, 6 * PX, 0, 6 * PX,   # ySuperscript
        1 * PX, 4 * PX,              # yStrikeoutSize, Position
        0,                  # sFamilyClass
        b"\x02\x0b\x05\x00\x00\x00\x00\x00\x00\x00",  # panose
        0x00000003, 0, 0, 0,         # unicode ranges
        b"STPL",
        0x0040 | (0x0020 if weight_class >= 700 else 0),  # fsSelection (REGULAR / BOLD)
        first_cp,
        min(last_cp, 0xFFFF),
        asc, desc, gap,
        asc, abs(desc),
        0x00000001, 0,      # codePageRange1, 2
        7 * PX,             # sxHeight
        10 * PX,            # sCapHeight
        0,                  # usDefaultChar
        ord(" "),           # usBreakChar
        1,                  # usMaxContext
    )

    cmap_bytes = build_cmap(char_to_gid)
    name_bytes = build_name_table(family, subfamily, ps_name, "Version 1.0")
    post_bytes = struct.pack(">IIhhIIIII", 0x00030000, 0, -2 * PX, 1 * PX, 0, 0, 0, 0, 0)

    tables = {
        "OS/2": os2_bytes,
        "cmap": cmap_bytes,
        "glyf": glyf_bytes,
        "head": head_bytes,
        "hhea": hhea_bytes,
        "hmtx": hmtx_bytes,
        "loca": loca_bytes,
        "maxp": maxp_bytes,
        "name": name_bytes,
        "post": post_bytes,
    }

    num_tables = len(tables)
    entry_sel = num_tables.bit_length() - 1
    search_range = (1 << entry_sel) * 16
    range_shift = num_tables * 16 - search_range

    offset = 12 + num_tables * 16
    directory = bytearray()
    body = bytearray()
    head_offset = 0

    for tag in sorted(tables.keys()):
        raw = tables[tag]
        csum = checksum(raw)
        padded = pad4(raw)
        if tag == "head":
            head_offset = offset
        directory.extend(struct.pack(">4sIII", tag.encode("ascii"), csum, offset, len(raw)))
        body.extend(padded)
        offset += len(padded)

    sfnt_header = struct.pack(">IHHHH", 0x00010000, num_tables, search_range, entry_sel, range_shift)
    full = bytearray(sfnt_header + bytes(directory) + bytes(body))

    # Patch head.checkSumAdjustment
    whole_csum = checksum(bytes(full))
    adj = (0xB1B0AFBA - whole_csum) & 0xFFFFFFFF
    struct.pack_into(">I", full, head_offset + 8, adj)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(bytes(full))
    print(f"[font] {family} ({len(glyph_order)} glyphs) -> {out_path}")


if __name__ == "__main__":
    fonts_dir = Path("games/fortress-meadow/public/assets/fonts")
    compile_ttf(BODY_GLYPHS, "MeadowBody", "Regular", "MeadowBody-Regular", 400, fonts_dir / "meadow_body.ttf")
    compile_ttf(DISPLAY_GLYPHS, "MeadowDisplay", "Bold", "MeadowDisplay-Bold", 700, fonts_dir / "meadow_display.ttf")
