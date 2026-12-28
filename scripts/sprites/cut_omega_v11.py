#!/usr/bin/env python3
"""Omega Core at final-boss size (V11-12): 128 px frames cut from the same Higgsfield sheets as the 64 px atlas.

The first cut squeezed 290 px cells into 64, so the last boss was the size of a turret. Both sheets (body 4x3, extras
4x3) are re-cut at one scale and every frame is hung on the sphere, not on its bounding box, so auras, beams and
loose shells never move the body. Frame names are those of the old atlas. Provenance: the two sheets' own notes.

  cd scripts/sprites && ../../.venv/bin/python cut_omega_v11.py
"""
from __future__ import annotations

import json
import statistics
from collections import deque
from pathlib import Path

from PIL import Image

import hf_sheet_to_atlas as cutter
from cut_enemy_sheet import BOSS_CELL_ROLES, BOSS_EXTRA_CELL_ROLES

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets/sprites/source/bosses/hf_v2"
OUT = ROOT / "assets/sprites/bosses/omega_core.png"
CELL = 128
SCALE = 0.40
# Where the sphere's left edge and top edge sit in the frame. The bottom shell of idle 0 then rests on row 112.
SPHERE = (49, 46)
SHEETS = ((SRC / "boss_omega_core_v2_a.png", BOSS_CELL_ROLES), (SRC / "omega_core_extra_a.png", BOSS_EXTRA_CELL_ROLES))


def sphere_corner(image: Image.Image) -> tuple[int, int]:
    """Left and top of the biggest violet shape: the sphere (reds, beams and auras are not violet)."""
    w, h = image.size
    px = image.load()
    violet = [[px[x, y][3] > 0 and px[x, y][2] >= px[x, y][0] - 6 and sum(px[x, y][:3]) > 120 for x in range(w)] for y in range(h)]
    seen = [[False] * w for _ in range(h)]
    best: list[tuple[int, int]] = []
    for sy in range(h):
        for sx in range(w):
            if seen[sy][sx] or not violet[sy][sx]:
                continue
            queue, shape = deque([(sx, sy)]), []
            seen[sy][sx] = True
            while queue:
                x, y = queue.popleft()
                shape.append((x, y))
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and violet[ny][nx] and not seen[ny][nx]:
                        seen[ny][nx] = True
                        queue.append((nx, ny))
            middle = sum(x for x, _ in shape) / len(shape) / w
            if len(shape) > len(best) and 0.32 < middle < 0.68:
                best = shape
    # Medians of the outer rows and columns ignore a cable or a chip stuck to the edge.
    xs = sorted(x for x, _ in best)
    ys = sorted(y for _, y in best)
    return xs[len(xs) // 100], ys[len(ys) // 100]


def key(image: Image.Image) -> Image.Image:
    """Key the magenta by hand: the shared key's decast maps violet to the hero's greys, and this boss is violet."""
    px = image.load()
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, _ = px[x, y]
            if r > 150 and b > 150 and g < 90 and abs(r - b) < 70:
                px[x, y] = (0, 0, 0, 0)
            elif r > 120 and b > 0.45 * r and g < 0.45 * r and r > b + 25:
                px[x, y] = (r, g, int(g * 0.9 + 12), 255)  # an aura edge blended with the key: back to red
            elif r > 60 and b > 60 and g < 0.55 * min(r, b):
                px[x, y] = (int(r * 0.42), int(g * 0.9), int(b * 0.5), 255)  # outline tinted by the key: back to dark violet
    return image


def drop_edge_specks(frame: Image.Image) -> Image.Image:
    """Clear crumbs of the neighbouring cell: shapes under 8 px within 10 px of the frame edge."""
    px = frame.load()
    mask = [[px[x, y][3] > 0 for x in range(CELL)] for y in range(CELL)]
    for shape in cutter.connected_component_areas(mask):
        if len(shape) < 8 and any(x < 10 or y < 10 or x >= CELL - 10 or y >= CELL - 10 for x, y in shape):
            for x, y in shape:
                px[x, y] = (0, 0, 0, 0)
    return frame


def lift(image: Image.Image) -> Image.Image:
    """A little more light on the shell so it reads against the Central Core's dark violet."""
    px = image.load()
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, a = px[x, y]
            if a and sum((r, g, b)) > 90:
                px[x, y] = (min(255, int(r * 1.14 + 6)), min(255, int(g * 1.08 + 3)), min(255, int(b * 1.24 + 12)), a)
    return image


def main() -> None:
    json_path = OUT.with_suffix(".json")
    old = json.load(json_path.open())
    names = list(old["frames"])
    frames: dict[str, Image.Image] = {}
    for path, roles in SHEETS:
        sheet = Image.open(path).convert("RGBA")
        cw, ch = sheet.width / 4, sheet.height / 3
        cells = {}
        for index in roles:
            col, row = index % 4, index // 4
            cell = sheet.crop((round(col * cw), round(row * ch), round((col + 1) * cw), round((row + 1) * ch)))
            small = lift(cutter.hard_alpha(cutter.mode_downscale(key(cell), SCALE, colors=96)))
            cells[index] = (small, *sphere_corner(small))
        for index, (role, i) in roles.items():
            small, sx, _ = cells[index]
            # One height per row: the sheet draws a row's spheres level, and a lit ring or a crack moves the measured top.
            sy = round(statistics.median(cells[k][2] for k in cells if k // 4 == index // 4))
            frame = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
            frame.paste(small, (SPHERE[0] - sx, SPHERE[1] - sy), small)
            frames[f"omega_core/{role}/{i:03d}"] = drop_edge_specks(frame)
    missing = [n for n in names if n not in frames]
    if missing:
        raise SystemExit(f"sheets do not cover {missing}")
    per_row = 6
    atlas = Image.new("RGBA", (per_row * CELL, -(-len(names) // per_row) * CELL), (0, 0, 0, 0))
    entries = {}
    for k, name in enumerate(names):
        x, y = k % per_row * CELL, k // per_row * CELL
        atlas.paste(frames[name], (x, y))
        entries[name] = {"frame": {"x": x, "y": y, "w": CELL, "h": CELL}, "rotated": False, "trimmed": False,
                         "spriteSourceSize": {"x": 0, "y": 0, "w": CELL, "h": CELL}, "sourceSize": {"w": CELL, "h": CELL}}
    atlas = cutter.quantize_with_fixed(atlas, 64, ((0xE2, 0x3A, 0x3A), (0xFF, 0x8A, 0x2A), (0xFF, 0xD2, 0x7A)))
    atlas.save(OUT, optimize=True)
    meta = dict(old.get("meta", {}))
    meta.update({"app": "scripts/sprites/cut_omega_v11.py", "size": {"w": atlas.width, "h": atlas.height}})
    json.dump({"frames": entries, "meta": meta}, json_path.open("w"), indent=2)
    boxes = [frames[n].getchannel("A").getbbox() for n in names]
    print(f"omega_core: {len(names)} frames of {CELL}, atlas {atlas.size}; boxes {boxes}")


if __name__ == "__main__":
    main()
