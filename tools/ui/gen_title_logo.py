#!/usr/bin/env python3
"""
Generates a high-resolution, bold-outlined 2D illustrated Title Logo for
Fortress Meadow (Option 2: Sculpted "Fortress Pot" Crest + Open Wordmark),
with a modular `--crest` flag supporting both `fortress-pot` (default) and
`stone-battlement` for future comparison.

Renders the authored SVG cleanly to a crisp alpha-transparent PNG via Inkscape.

Usage:
    python3 tools/ui/gen_title_logo.py
    python3 tools/ui/gen_title_logo.py --crest stone-battlement
"""

from __future__ import annotations

import argparse
import subprocess
from pathlib import Path


GLYPHS: dict[str, tuple[float, str]] = {
    "F": (
        74,
        "M 6,4 L 70,4 L 68,24 L 30,24 L 30,43 L 60,43 L 58,61 L 30,61 L 30,96 L 6,96 Z",
    ),
    "O": (
        88,
        "M 44,2 C 72,2 85,20 85,50 C 85,80 72,98 44,98 C 16,98 3,80 3,50 C 3,20 16,2 44,2 Z "
        "M 44,24 C 32,24 27,34 27,50 C 27,66 32,76 44,76 C 56,76 61,66 61,50 C 61,34 56,24 44,24 Z",
    ),
    "R": (
        82,
        "M 6,4 L 52,4 C 71,4 80,14 80,32 C 80,45 73,54 61,58 L 80,96 L 54,96 L 39,62 L 30,62 L 30,96 L 6,96 Z "
        "M 30,22 L 30,44 L 47,44 C 54,44 57,40 57,33 C 57,26 54,22 47,22 Z",
    ),
    "T": (
        78,
        "M 3,4 L 75,4 L 75,25 L 51,25 L 51,96 L 27,96 L 27,25 L 3,25 Z",
    ),
    "E": (
        74,
        "M 6,4 L 70,4 L 68,24 L 30,24 L 30,41 L 62,41 L 60,59 L 30,59 L 30,76 L 70,76 L 70,96 L 6,96 Z",
    ),
    "S": (
        78,
        "M 71,24 C 63,19 54,17 44,17 C 34,17 29,21 29,26 C 29,32 36,35 49,38 C 66,42 76,51 76,68 "
        "C 76,87 62,98 39,98 C 24,98 12,94 4,87 L 13,68 C 21,74 30,77 40,77 C 49,77 53,74 53,68 "
        "C 53,62 47,59 35,56 C 17,52 6,43 6,27 C 6,10 20,2 42,2 C 55,2 66,5 75,10 Z",
    ),
    "M": (
        104,
        "M 6,4 L 32,4 L 52,48 L 72,4 L 98,4 L 98,96 L 75,96 L 75,45 L 58,82 L 46,82 L 29,45 L 29,96 L 6,96 Z",
    ),
    "A": (
        88,
        "M 31,4 L 57,4 L 86,96 L 61,96 L 56,77 L 32,77 L 27,96 L 2,96 Z "
        "M 44,28 L 36,58 L 52,58 Z",
    ),
    "D": (
        84,
        "M 6,4 L 46,4 C 71,4 82,21 82,50 C 82,79 71,96 46,96 L 6,96 Z "
        "M 30,24 L 30,76 L 44,76 C 55,76 59,66 59,50 C 59,34 55,24 44,24 Z",
    ),
    "W": (
        112,
        "M 3,4 L 27,4 L 37,60 L 49,18 L 63,18 L 75,60 L 85,4 L 109,4 L 90,96 L 67,96 L 56,56 L 45,96 L 22,96 Z",
    ),
}


def build_word_paths(
    word: str,
    cx: float,
    y: float,
    scale_x: float,
    scale_y: float,
    tracking: float,
) -> list[tuple[str, float, float, float, float]]:
    widths = [GLYPHS[ch][0] * scale_x for ch in word]
    total_w = sum(widths) + tracking * max(0, len(word) - 1)
    cursor = cx - total_w / 2.0
    placed: list[tuple[str, float, float, float, float]] = []
    for ch, w in zip(word, widths):
        placed.append((ch, cursor, y, scale_x, scale_y))
        cursor += w + tracking
    return placed


def render_word_group(
    word_id: str,
    placed: list[tuple[str, float, float, float, float]],
    fill_id: str,
    extrude_fill: str,
    extrude_dy: float,
    outline_color: str,
    outline_width: float,
    top_rim_color: str,
    stone_masonry: bool = False,
) -> tuple[str, str]:
    """Returns (defs_clips, group_svg)."""
    defs_parts: list[str] = []
    parts: list[str] = []

    if stone_masonry:
        clip_paths = []
        for ch, tx, ty, sx, sy in placed:
            d = GLYPHS[ch][1]
            clip_paths.append(
                f'<path d="{d}" transform="translate({tx:.1f},{ty:.1f}) scale({sx:.3f},{sy:.3f})" clip-rule="evenodd"/>'
            )
        defs_parts.append(f'<clipPath id="clip-{word_id}">{"".join(clip_paths)}</clipPath>')

    # 1. Soft unified drop-shadow behind entire word
    parts.append('<g fill-rule="evenodd">')
    for ch, tx, ty, sx, sy in placed:
        d = GLYPHS[ch][1]
        parts.append(
            f'<path d="{d}" transform="translate({tx:.1f},{ty + extrude_dy + 6:.1f}) scale({sx:.3f},{sy:.3f})" '
            f'fill="rgba(20,10,4,0.38)" stroke="rgba(20,10,4,0.38)" stroke-width="{outline_width + 5:.1f}" '
            f'stroke-linejoin="round" stroke-linecap="round"/>'
        )
    parts.append("</g>")

    # 2. Outer dark ink around 3D extrusion
    parts.append('<g fill-rule="evenodd">')
    for ch, tx, ty, sx, sy in placed:
        d = GLYPHS[ch][1]
        parts.append(
            f'<path d="{d}" transform="translate({tx:.1f},{ty + extrude_dy:.1f}) scale({sx:.3f},{sy:.3f})" '
            f'fill="{extrude_fill}" stroke="{outline_color}" stroke-width="{outline_width:.1f}" '
            f'stroke-linejoin="round" stroke-linecap="round"/>'
        )
    parts.append("</g>")

    # 3. 3D extrusion fill
    parts.append('<g fill-rule="evenodd">')
    for ch, tx, ty, sx, sy in placed:
        d = GLYPHS[ch][1]
        parts.append(
            f'<path d="{d}" transform="translate({tx:.1f},{ty + extrude_dy:.1f}) scale({sx:.3f},{sy:.3f})" '
            f'fill="{extrude_fill}"/>'
        )
    parts.append("</g>")

    # 4. Front face outer dark ink
    parts.append('<g fill-rule="evenodd">')
    for ch, tx, ty, sx, sy in placed:
        d = GLYPHS[ch][1]
        parts.append(
            f'<path d="{d}" transform="translate({tx:.1f},{ty:.1f}) scale({sx:.3f},{sy:.3f})" '
            f'fill="none" stroke="{outline_color}" stroke-width="{outline_width:.1f}" '
            f'stroke-linejoin="round" stroke-linecap="round"/>'
        )
    parts.append("</g>")

    # 5. Front face gradient fill + crisp inner top highlight
    parts.append('<g fill-rule="evenodd">')
    for ch, tx, ty, sx, sy in placed:
        d = GLYPHS[ch][1]
        parts.append(
            f'<path d="{d}" transform="translate({tx:.1f},{ty:.1f}) scale({sx:.3f},{sy:.3f})" '
            f'fill="url(#{fill_id})"/>'
        )
        parts.append(
            f'<path d="{d}" transform="translate({tx:.1f},{ty:.1f}) scale({sx:.3f},{sy:.3f})" '
            f'fill="none" stroke="{top_rim_color}" stroke-width="2.8" stroke-opacity="0.68" '
            f'stroke-linejoin="round"/>'
        )
    parts.append("</g>")

    # 6. Clipped subtle horizontal stone-block seams (zero stray floating marks!)
    if stone_masonry and placed:
        y0 = placed[0][2]
        lh = 100.0 * placed[0][4]
        seam1 = y0 + lh * 0.44
        seam2 = y0 + lh * 0.74
        parts.append(f'<g clip-path="url(#clip-{word_id})" opacity="0.34">')
        parts.append(f'<line x1="60" y1="{seam1:.1f}" x2="980" y2="{seam1:.1f}" stroke="#6c5f4e" stroke-width="2.6"/>')
        parts.append(f'<line x1="60" y1="{seam1 + 2.6:.1f}" x2="980" y2="{seam1 + 2.6:.1f}" stroke="#fffdf4" stroke-width="2.0" opacity="0.7"/>')
        parts.append(f'<line x1="60" y1="{seam2:.1f}" x2="980" y2="{seam2:.1f}" stroke="#6c5f4e" stroke-width="2.4"/>')
        parts.append(f'<line x1="60" y1="{seam2 + 2.4:.1f}" x2="980" y2="{seam2 + 2.4:.1f}" stroke="#fffdf4" stroke-width="1.8" opacity="0.65"/>')
        parts.append("</g>")

    return "\n".join(defs_parts), "\n".join(parts)


def crest_fortress_pot(cx: float, base_y: float) -> str:
    """
    Illustrated Option 2 Hero Crest: A cozy castle-shaped stone & terracotta
    planter pot with crenellated battlement rim, tiny arched wooden gate,
    overflowing garden soil, plump golden onion, lush leafy sprouts,
    meadow daisies, and a hero's sword planted blade-down in the soil.
    """
    return f'''
  <g id="crest-fortress-pot" transform="translate({cx:.1f}, {base_y:.1f}) scale(1.12)">
    <!-- === BACK LAYER: Lush meadow foliage bursting out of the fortress pot === -->
    <path d="M -90,-106 C -106,-132 -88,-166 -58,-160 C -44,-184 -10,-186 2,-166
             C 16,-186 50,-184 62,-160 C 90,-166 106,-132 90,-106 Z"
          fill="url(#foliageDark)" stroke="#26150b" stroke-width="5.6" stroke-linejoin="round"/>

    <!-- Arching leafy shoots -->
    <path d="M -42,-116 C -60,-152 -78,-168 -98,-166 C -76,-150 -62,-132 -54,-110 Z"
          fill="url(#leafBright)" stroke="#26150b" stroke-width="4.6" stroke-linejoin="round"/>
    <path d="M 40,-116 C 58,-152 78,-168 98,-164 C 76,-148 62,-130 52,-110 Z"
          fill="url(#leafBright)" stroke="#26150b" stroke-width="4.6" stroke-linejoin="round"/>

    <!-- Rich garden soil mound -->
    <path d="M -86,-106 C -68,-132 68,-132 86,-106 Z"
          fill="#633f24" stroke="#26150b" stroke-width="4.8" stroke-linejoin="round"/>
    <path d="M -62,-114 C -34,-125 34,-125 62,-114" fill="none" stroke="#855835" stroke-width="3.8" stroke-linecap="round"/>

    <!-- === HERO SWORD PLANTED BLADE-DOWN INTO THE GARDEN SOIL (iconic cozy defender motif!) === -->
    <g transform="translate(2, -138) rotate(13)">
      <!-- Visible upper steel blade entering the soil -->
      <path d="M -7,-22 L 7,-22 L 5.5,24 L -5.5,24 Z"
            fill="url(#swordBlade)" stroke="#26150b" stroke-width="4.6" stroke-linejoin="round"/>
      <line x1="0" y1="-20" x2="0" y2="20" stroke="#ffffff" stroke-width="2.4" opacity="0.82"/>
      <!-- Golden Crossguard -->
      <path d="M -25,-22 C -25,-29 -14,-32 0,-32 C 14,-32 25,-29 25,-22 C 25,-16 14,-13 0,-13 C -14,-13 -25,-16 -25,-22 Z"
            fill="url(#goldTrim)" stroke="#26150b" stroke-width="4.8" stroke-linejoin="round"/>
      <circle cx="0" cy="-22.5" r="5" fill="#fff5be" stroke="#7c4f18" stroke-width="2"/>
      <!-- Leather-wrapped Hilt -->
      <rect x="-6.5" y="-56" width="13" height="26" rx="3"
            fill="#8c4c26" stroke="#26150b" stroke-width="4.6"/>
      <line x1="-5" y1="-48" x2="5" y2="-45" stroke="#c8844c" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="-5" y1="-39" x2="5" y2="-36" stroke="#c8844c" stroke-width="2.4" stroke-linecap="round"/>
      <!-- Golden Pommel -->
      <circle cx="0" cy="-62" r="9.5" fill="url(#goldTrim)" stroke="#26150b" stroke-width="4.6"/>
      <circle cx="-2.5" cy="-64.5" r="2.8" fill="#fff9d6"/>
    </g>

    <!-- Plump golden-cream Onion Bulb peeking happily from the left soil -->
    <g transform="translate(-44, -124) rotate(-10)">
      <path d="M 0,-28 C 16,-24 26,-10 24,6 C 22,20 12,26 0,26 C -12,26 -22,20 -24,6 C -26,-10 -16,-24 0,-28 Z"
            fill="url(#onionBulb)" stroke="#26150b" stroke-width="4.6" stroke-linejoin="round"/>
      <path d="M -8,-18 C -14,-8 -14,6 -8,16" fill="none" stroke="#fffdf0" stroke-width="3.2" stroke-linecap="round" opacity="0.85"/>
      <path d="M 5,-18 C 10,-6 10,8 5,18" fill="none" stroke="#c88d3a" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/>
      <!-- Twin onion sprouts -->
      <path d="M -2,-26 C -10,-46 -26,-52 -32,-44 C -24,-34 -14,-28 -4,-24 Z"
            fill="url(#leafBright)" stroke="#26150b" stroke-width="4" stroke-linejoin="round"/>
      <path d="M 2,-26 C 8,-48 22,-54 28,-46 C 20,-36 12,-30 4,-24 Z"
            fill="url(#leafMid)" stroke="#26150b" stroke-width="4" stroke-linejoin="round"/>
    </g>

    <!-- Cheerful Meadow Daisies & Sprout Cluster on the right soil -->
    <g transform="translate(46, -132)">
      <path d="M -16,14 C -28,-4 -14,-22 0,-12 C 12,-24 30,-10 18,12 Z"
            fill="url(#leafBright)" stroke="#26150b" stroke-width="4.2" stroke-linejoin="round"/>
      <g transform="translate(8, -10)">
        <circle cx="0" cy="-12" r="7.5" fill="#fffdf6" stroke="#26150b" stroke-width="3"/>
        <circle cx="11" cy="-4" r="7.5" fill="#fffdf6" stroke="#26150b" stroke-width="3"/>
        <circle cx="7" cy="9" r="7.5" fill="#fffdf6" stroke="#26150b" stroke-width="3"/>
        <circle cx="-7" cy="9" r="7.5" fill="#fffdf6" stroke="#26150b" stroke-width="3"/>
        <circle cx="-11" cy="-4" r="7.5" fill="#fffdf6" stroke="#26150b" stroke-width="3"/>
        <circle cx="0" cy="0" r="8" fill="#ffc938" stroke="#26150b" stroke-width="3"/>
        <circle cx="-2.5" cy="-2.5" r="2.4" fill="#fff6be"/>
      </g>
      <g transform="translate(-20, -2) scale(0.76)">
        <circle cx="0" cy="-12" r="7.5" fill="#fffdf6" stroke="#26150b" stroke-width="3.4"/>
        <circle cx="11" cy="-4" r="7.5" fill="#fffdf6" stroke="#26150b" stroke-width="3.4"/>
        <circle cx="7" cy="9" r="7.5" fill="#fffdf6" stroke="#26150b" stroke-width="3.4"/>
        <circle cx="-7" cy="9" r="7.5" fill="#fffdf6" stroke="#26150b" stroke-width="3.4"/>
        <circle cx="-11" cy="-4" r="7.5" fill="#fffdf6" stroke="#26150b" stroke-width="3.4"/>
        <circle cx="0" cy="0" r="8" fill="#ffae34" stroke="#26150b" stroke-width="3.4"/>
      </g>
    </g>

    <!-- === MAIN BODY: Castle-Shaped Stone & Terracotta Planter Pot === -->
    <path d="M -94,-94 L 94,-94 L 82,-18 C 80,-6 70,0 56,0 L -56,0 C -70,0 -80,-6 -82,-18 Z"
          fill="url(#potStoneBody)" stroke="#26150b" stroke-width="6" stroke-linejoin="round"/>

    <!-- Warm terracotta clay base band -->
    <path d="M -84,-28 L 84,-28 L 81,-16 C 79,-6 70,0 56,0 L -56,0 C -70,0 -79,-6 -81,-16 Z"
          fill="url(#terracottaRim)" stroke="#26150b" stroke-width="4.8" stroke-linejoin="round"/>
    <path d="M -78,-22 L 78,-22" stroke="#f2a274" stroke-width="2.8" stroke-linecap="round" opacity="0.72"/>

    <!-- Carved stone masonry seams on pot walls -->
    <g stroke="#6b6154" stroke-width="2.8" stroke-linecap="round" opacity="0.62">
      <line x1="-88" y1="-64" x2="88" y2="-64"/>
      <line x1="-48" y1="-92" x2="-46" y2="-64"/>
      <line x1="48" y1="-92" x2="46" y2="-64"/>
      <line x1="-66" y1="-64" x2="-63" y2="-28"/>
      <line x1="66" y1="-64" x2="63" y2="-28"/>
      <line x1="-30" y1="-64" x2="-29" y2="-28"/>
      <line x1="30" y1="-64" x2="29" y2="-28"/>
    </g>

    <!-- Sunlit left rim & soft right wall shade -->
    <path d="M -88,-88 L -77,-32" stroke="#fffbf0" stroke-width="5" stroke-linecap="round" opacity="0.48"/>
    <path d="M 88,-88 L 77,-32" stroke="#463e34" stroke-width="7" stroke-linecap="round" opacity="0.24"/>

    <!-- Crenellated Castle Battlement Pot Collar -->
    <path d="M -108,-90 L -108,-115 C -108,-120 -104,-124 -99,-124 L -68,-124 C -63,-124 -59,-120 -59,-115 L -59,-105
             L -36,-105 L -36,-115 C -36,-120 -32,-124 -27,-124 L 27,-124 C 32,-124 36,-120 36,-115 L 36,-105
             L 59,-105 L 59,-115 C 59,-120 63,-124 68,-124 L 99,-124 C 104,-124 108,-120 108,-115 L 108,-90
             C 108,-85 103,-81 96,-81 L -96,-81 C -103,-81 -108,-85 -108,-90 Z"
          fill="url(#potStoneRim)" stroke="#26150b" stroke-width="6" stroke-linejoin="round"/>
    <path d="M -98,-117 L -68,-117 M -27,-117 L 27,-117 M 68,-117 L 98,-117"
          stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" opacity="0.74"/>
    <path d="M -98,-87 L 98,-87" stroke="#7d7262" stroke-width="3.2" stroke-linecap="round" opacity="0.55"/>

    <!-- Tiny Arched Wooden Fortress Gate centered on front of pot -->
    <g transform="translate(0, -28)">
      <path d="M -25,4 L -25,-26 C -25,-42 -14,-52 0,-52 C 14,-52 25,-42 25,-26 L 25,4 Z"
            fill="#9b9180" stroke="#26150b" stroke-width="4.8" stroke-linejoin="round"/>
      <path d="M -18,2 L -18,-25 C -18,-36 -10,-44 0,-44 C 10,-44 18,-36 18,-25 L 18,2 Z"
            fill="url(#gateWood)" stroke="#26150b" stroke-width="4.2" stroke-linejoin="round"/>
      <line x1="-6" y1="-41" x2="-6" y2="1" stroke="#4a2812" stroke-width="2.2"/>
      <line x1="6" y1="-41" x2="6" y2="1" stroke="#4a2812" stroke-width="2.2"/>
      <rect x="-17" y="-26" width="12" height="5" rx="2" fill="#5e6873" stroke="#26150b" stroke-width="2"/>
      <rect x="-17" y="-12" width="12" height="5" rx="2" fill="#5e6873" stroke="#26150b" stroke-width="2"/>
      <circle cx="9" cy="-16" r="4.2" fill="none" stroke="#ffd86b" stroke-width="2.8"/>
      <circle cx="9" cy="-19.5" r="2.2" fill="#ffe99c"/>
    </g>

    <!-- Draping moss clusters on pot battlements -->
    <path d="M -94,-96 C -96,-82 -86,-72 -76,-76 C -70,-66 -58,-68 -56,-80 C -48,-76 -42,-84 -46,-94 Z"
          fill="url(#mossGrad)" stroke="#26150b" stroke-width="4" stroke-linejoin="round"/>
    <path d="M 54,-94 C 50,-84 58,-76 66,-80 C 70,-68 84,-68 88,-80 C 96,-78 100,-88 94,-96 Z"
          fill="url(#mossGrad)" stroke="#26150b" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="-78" cy="-86" r="3.4" fill="#c9f578" opacity="0.8"/>
    <circle cx="76" cy="-85" r="3.4" fill="#c9f578" opacity="0.8"/>
  </g>
'''


def crest_stone_battlement(cx: float, base_y: float) -> str:
    """Optional alternate crest: classic mossy stone castle battlement crown."""
    return f'''
  <g id="crest-stone-battlement" transform="translate({cx:.1f}, {base_y:.1f}) scale(1.15)">
    <path d="M -92,-4 L -92,-72 L -60,-72 L -60,-52 L -34,-52 L -34,-82 L 34,-82 L 34,-52 L 60,-52 L 60,-72 L 92,-72 L 92,-4 Z"
          fill="url(#potStoneBody)" stroke="#26150b" stroke-width="6" stroke-linejoin="round"/>
    <g stroke="#6b6154" stroke-width="2.8" opacity="0.6">
      <line x1="-88" y1="-34" x2="88" y2="-34"/>
      <line x1="-54" y1="-52" x2="-54" y2="-34"/>
      <line x1="54" y1="-52" x2="54" y2="-34"/>
    </g>
    <path d="M -22,-4 L -22,-32 C -22,-44 -12,-52 0,-52 C 12,-52 22,-44 22,-32 L 22,-4 Z"
          fill="url(#gateWood)" stroke="#26150b" stroke-width="4.8" stroke-linejoin="round"/>
    <path d="M -86,-66 C -84,-52 -70,-50 -62,-58 C -56,-48 -42,-50 -40,-60"
          fill="url(#mossGrad)" stroke="#26150b" stroke-width="4" stroke-linejoin="round"/>
  </g>
'''


def generate_logo_svg(crest_kind: str) -> str:
    width = 1040
    height = 540
    cx = width / 2.0

    # 1. Crest nestled cleanly right above FORTRESS (with pommel headroom at top!)
    crest_svg = (
        crest_stone_battlement(cx, 224)
        if crest_kind == "stone-battlement"
        else crest_fortress_pot(cx, 236)
    )

    # 2. Line 1: FORTRESS (chunky sculpted sunlit limestone lettering)
    fortress_placed = build_word_paths(
        "FORTRESS",
        cx=cx,
        y=232,
        scale_x=1.22,
        scale_y=1.18,
        tracking=12.0,
    )
    fortress_defs, fortress_svg = render_word_group(
        "fortress",
        fortress_placed,
        fill_id="stoneLetterGrad",
        extrude_fill="#6b6052",
        extrude_dy=13.0,
        outline_color="#24130a",
        outline_width=13.5,
        top_rim_color="#fffef5",
        stone_masonry=True,
    )

    # 3. Line 2: MEADOW (larger, warm sunlit butter-cream to fresh meadow-green lettering)
    meadow_placed = build_word_paths(
        "MEADOW",
        cx=cx,
        y=362,
        scale_x=1.42,
        scale_y=1.40,
        tracking=13.0,
    )
    meadow_defs, meadow_svg = render_word_group(
        "meadow",
        meadow_placed,
        fill_id="meadowLetterGrad",
        extrude_fill="#3c6b24",
        extrude_dy=14.0,
        outline_color="#211108",
        outline_width=14.0,
        top_rim_color="#ffffff",
        stone_masonry=False,
    )

    # 4. Integrated organic moss & grass accents hugging the wordmark
    accents_svg = '''
  <g id="wordmark-botanicals">
    <!-- Draping moss + tiny leaf on top of F & S of FORTRESS -->
    <g transform="translate(106, 228)">
      <path d="M 2,10 C -2,-4 16,-10 26,-2 C 36,-12 58,-6 56,10
               C 52,20 38,22 32,15 C 22,24 6,22 2,10 Z"
            fill="url(#mossGrad)" stroke="#24130a" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M 10,16 C 4,28 8,36 16,32 C 20,26 18,18 14,14 Z"
            fill="url(#leafBright)" stroke="#24130a" stroke-width="3.6" stroke-linejoin="round"/>
    </g>
    <g transform="translate(860, 228)">
      <path d="M 2,10 C -2,-4 16,-12 28,-2 C 40,-10 58,-2 54,12
               C 48,22 34,22 26,15 C 18,22 6,20 2,10 Z"
            fill="url(#mossGrad)" stroke="#24130a" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M 46,16 C 52,28 48,36 40,32 C 36,26 38,18 42,14 Z"
            fill="url(#leafBright)" stroke="#24130a" stroke-width="3.6" stroke-linejoin="round"/>
    </g>

    <!-- Cheerful grass tufts + daisies hugging bottom-left & bottom-right of MEADOW -->
    <g transform="translate(106, 496)">
      <path d="M 0,14 C -18,-6 -28,-22 -24,-34 C -12,-20 -4,-8 2,4
               C 4,-16 14,-34 26,-38 C 20,-18 16,-4 14,14 Z"
            fill="url(#leafBright)" stroke="#211108" stroke-width="4.8" stroke-linejoin="round"/>
      <g transform="translate(-14, 4) scale(0.78)">
        <circle cx="0" cy="-10" r="6.5" fill="#fffdf6" stroke="#211108" stroke-width="3.4"/>
        <circle cx="9.5" cy="-3" r="6.5" fill="#fffdf6" stroke="#211108" stroke-width="3.4"/>
        <circle cx="6" cy="8" r="6.5" fill="#fffdf6" stroke="#211108" stroke-width="3.4"/>
        <circle cx="-6" cy="8" r="6.5" fill="#fffdf6" stroke="#211108" stroke-width="3.4"/>
        <circle cx="-9.5" cy="-3" r="6.5" fill="#fffdf6" stroke="#211108" stroke-width="3.4"/>
        <circle cx="0" cy="0" r="7" fill="#ffc938" stroke="#211108" stroke-width="3.4"/>
      </g>
    </g>

    <g transform="translate(934, 496) scale(-1, 1)">
      <path d="M 0,14 C -18,-6 -28,-22 -24,-34 C -12,-20 -4,-8 2,4
               C 4,-16 14,-34 26,-38 C 20,-18 16,-4 14,14 Z"
            fill="url(#leafBright)" stroke="#211108" stroke-width="4.8" stroke-linejoin="round"/>
      <g transform="translate(-14, 4) scale(0.78)">
        <circle cx="0" cy="-10" r="6.5" fill="#fffdf6" stroke="#211108" stroke-width="3.4"/>
        <circle cx="9.5" cy="-3" r="6.5" fill="#fffdf6" stroke="#211108" stroke-width="3.4"/>
        <circle cx="6" cy="8" r="6.5" fill="#fffdf6" stroke="#211108" stroke-width="3.4"/>
        <circle cx="-6" cy="8" r="6.5" fill="#fffdf6" stroke="#211108" stroke-width="3.4"/>
        <circle cx="-9.5" cy="-3" r="6.5" fill="#fffdf6" stroke="#211108" stroke-width="3.4"/>
        <circle cx="0" cy="0" r="7" fill="#ffc938" stroke="#211108" stroke-width="3.4"/>
      </g>
    </g>
  </g>
'''

    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}">
  <defs>
    {fortress_defs}
    {meadow_defs}
    <linearGradient id="potStoneBody" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ebe4d4"/>
      <stop offset="52%" stop-color="#d2c8b4"/>
      <stop offset="100%" stop-color="#a89e89"/>
    </linearGradient>
    <linearGradient id="potStoneRim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#faf6eb"/>
      <stop offset="48%" stop-color="#e2d9c5"/>
      <stop offset="100%" stop-color="#b8ae99"/>
    </linearGradient>
    <linearGradient id="terracottaRim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#dc7e4c"/>
      <stop offset="55%" stop-color="#bf5d34"/>
      <stop offset="100%" stop-color="#924121"/>
    </linearGradient>
    <linearGradient id="gateWood" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#b8723a"/>
      <stop offset="55%" stop-color="#8f5126"/>
      <stop offset="100%" stop-color="#693818"/>
    </linearGradient>
    <linearGradient id="swordBlade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#f2f7fc"/>
      <stop offset="50%" stop-color="#cdd9e6"/>
      <stop offset="100%" stop-color="#94a8bd"/>
    </linearGradient>
    <linearGradient id="goldTrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fff0a6"/>
      <stop offset="50%" stop-color="#eab446"/>
      <stop offset="100%" stop-color="#b57822"/>
    </linearGradient>
    <linearGradient id="foliageDark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#5ca842"/>
      <stop offset="100%" stop-color="#356e28"/>
    </linearGradient>
    <linearGradient id="leafMid" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#92d654"/>
      <stop offset="100%" stop-color="#4d9434"/>
    </linearGradient>
    <linearGradient id="leafBright" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#bdf06e"/>
      <stop offset="100%" stop-color="#64b042"/>
    </linearGradient>
    <linearGradient id="mossGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#a8e45c"/>
      <stop offset="100%" stop-color="#549634"/>
    </linearGradient>
    <radialGradient id="onionBulb" cx="38%" cy="32%" r="68%">
      <stop offset="0%" stop-color="#fff8dc"/>
      <stop offset="48%" stop-color="#f5d484"/>
      <stop offset="100%" stop-color="#d49642"/>
    </radialGradient>
    <linearGradient id="stoneLetterGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fffcf2"/>
      <stop offset="42%" stop-color="#f2e6cc"/>
      <stop offset="78%" stop-color="#d8c7a4"/>
      <stop offset="100%" stop-color="#baa782"/>
    </linearGradient>
    <linearGradient id="meadowLetterGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="42%" stop-color="#fff6cc"/>
      <stop offset="76%" stop-color="#d2ec80"/>
      <stop offset="100%" stop-color="#8cc84b"/>
    </linearGradient>
  </defs>

  {crest_svg}
  <g id="wordmark-fortress">{fortress_svg}</g>
  <g id="wordmark-meadow">{meadow_svg}</g>
  {accents_svg}
</svg>
'''


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate illustrated Fortress Meadow title logo.")
    parser.add_argument(
        "--crest",
        choices=("fortress-pot", "stone-battlement"),
        default="fortress-pot",
        help="Crest illustration variant (default: fortress-pot).",
    )
    parser.add_argument(
        "--width",
        type=int,
        default=1040,
        help="Exported PNG width in pixels (default: 1040).",
    )
    args = parser.parse_args()

    out_png = Path("games/fortress-meadow/public/assets/ui/title_logo.png")
    out_svg = Path("tools/ui/fortress_meadow_logo.svg")
    out_png.parent.mkdir(parents=True, exist_ok=True)
    out_svg.parent.mkdir(parents=True, exist_ok=True)

    svg_text = generate_logo_svg(args.crest)
    out_svg.write_text(svg_text, encoding="utf-8")

    subprocess.run(
        [
            "inkscape",
            str(out_svg),
            "--export-type=png",
            f"--export-filename={out_png}",
            f"--export-width={args.width}",
        ],
        check=True,
    )
    print(f"[logo] Rendered ({args.crest}, {args.width}px wide) -> {out_png}")


if __name__ == "__main__":
    main()
