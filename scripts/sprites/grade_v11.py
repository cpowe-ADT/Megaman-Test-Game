#!/usr/bin/env python3
"""Value grade for v1.1 (V11-11, V11-12): backdrops step back, the hero steps forward.

The v1.0 art drew backdrops as bright, saturated and detailed as the play layer, so a dark blue hero vanished in the
blue districts. This is the last step after the cutters:

  hero      lifts the armour blues and warms the amber, leaving outline, skin and white alone
  backdrop  pulls a parallax layer toward the district's haze colour (less contrast, less saturation, darker)

A graded PNG carries a `v11-grade` text chunk and is refused a second time, so the script is safe to run again after a
recut. Sizes, alpha and atlas JSON never change.

  .venv/bin/python scripts/sprites/grade_v11.py            # grade every file in the table in place
  .venv/bin/python scripts/sprites/grade_v11.py --check    # exit 1 when a file in the table is not graded
"""
from __future__ import annotations

import argparse
import colorsys
import sys
from pathlib import Path

from PIL import Image, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
MARK = "v11-grade"
HERO = "assets/sprites/player/main/player_main.png"

# district: haze colour the layers fade toward. Chosen away from the hero's blue: warm where the art allows it,
# otherwise a dark, low-saturation version of the district's own sky.
HAZE = {
    "relay": (22, 30, 52), "pyro": (46, 20, 22), "tide": (12, 38, 52), "volt": (34, 28, 58), "basalt": (44, 34, 30),
    "ferro": (30, 32, 44), "mire": (26, 40, 34), "gale": (34, 44, 66), "glacier": (34, 48, 72), "omega": (30, 18, 46),
}
# layer: (share of haze, value gain, saturation gain)
LAYER = {"far": (0.22, 0.86, 0.95), "mid": (0.18, 0.74, 0.92)}
# Districts whose art sits closest to the hero in hue or value step back further.
EXTRA = {"volt": 0.84, "ferro": 0.84, "glacier": 0.82, "tide": 0.90, "gale": 0.92}


def clamp(v: float) -> int:
    return max(0, min(255, int(round(v))))


def grade_backdrop(rgb: tuple[int, int, int], haze: tuple[int, int, int], layer: str, extra: float = 1.0) -> tuple[int, int, int]:
    share, value, sat = LAYER[layer]
    h, s, v = colorsys.rgb_to_hsv(*(c / 255 for c in rgb))
    # Soft knee: highlights are what compete with shots and the hero, so they come down more than the mid tones.
    v = v * value * extra
    if v > 0.5:
        v = 0.5 + (v - 0.5) * 0.45
    out = colorsys.hsv_to_rgb(h, s * sat, v)
    return tuple(clamp((c * 255) * (1 - share) + z * share) for c, z in zip(out, haze))  # type: ignore[return-value]


def grade_hero(rgb: tuple[int, int, int]) -> tuple[int, int, int]:
    h, s, v = colorsys.rgb_to_hsv(*(c / 255 for c in rgb))
    if 0.50 <= h <= 0.72 and s > 0.28 and v > 0.17:
        # Armour blue: a clear lift in the darks, a small one in the lights, still saturated.
        lifted = v + 1.55 * (v - 0.14) * (1 - v)
        return tuple(clamp(c * 255) for c in colorsys.hsv_to_rgb(h, min(1.0, s * 1.12 + 0.04), lifted))  # type: ignore[return-value]
    if 0.04 <= h <= 0.16 and s > 0.45 and v > 0.35:
        return tuple(clamp(c * 255) for c in colorsys.hsv_to_rgb(h, s, min(1.0, v * 1.12 + 0.04)))  # type: ignore[return-value]
    return rgb


def apply(path: Path, fn) -> Image.Image:
    image = Image.open(path).convert("RGBA")
    cache: dict[tuple[int, int, int], tuple[int, int, int]] = {}
    data = []
    for r, g, b, a in getattr(image, "get_flattened_data", image.getdata)():
        key = (r, g, b)
        if a and key not in cache:
            cache[key] = fn(key)
        data.append((*cache[key], a) if a else (r, g, b, a))
    image.putdata(data)
    return image


def targets() -> list[tuple[str, object]]:
    rows: list[tuple[str, object]] = [(HERO, grade_hero)]
    for district, haze in HAZE.items():
        for layer in LAYER:
            rows.append((f"assets/backgrounds/{district}/{district}_{layer}.png",
                         lambda rgb, haze=haze, layer=layer, extra=EXTRA.get(district, 1.0): grade_backdrop(rgb, haze, layer, extra)))
    return rows


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    missing = 0
    for rel, fn in targets():
        path = ROOT / rel
        done = Image.open(path).info.get(MARK)
        if args.check:
            missing += 0 if done else 1
            if not done:
                print(f"not graded: {rel}")
            continue
        if done:
            print(f"already graded: {rel}")
            continue
        image = apply(path, fn)
        info = PngImagePlugin.PngInfo()
        info.add_text(MARK, "1")
        image.save(path, optimize=True, pnginfo=info)
        print(f"graded: {rel}")
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
