"""V11-12: Omega's portrait shell goes from grey to the violet of the v1.1 sprite; its red eye and seams stay.

Runs on the shipped atlas in place. Only near-grey pixels change, so a second run changes nothing.
"""
import colorsys
from pathlib import Path

from PIL import Image

ATLAS = Path("assets/ui/portraits/portraits.png")
CELL = (144, 96, 48, 48)
BACKDROP = (0, 9, 28)

# Shadow to light, read from the omega_core idle frame.
RAMP = ((22, 12, 38), (52, 32, 96), (88, 58, 158), (128, 92, 206), (186, 158, 240))


def ramp(value: float) -> tuple[int, int, int]:
    at = max(0.0, min(0.9999, value)) * (len(RAMP) - 1)
    low = int(at)
    part = at - low
    return tuple(round(RAMP[low][c] + (RAMP[low + 1][c] - RAMP[low][c]) * part) for c in range(3))


def main() -> None:
    image = Image.open(ATLAS).convert("RGBA")
    px = image.load()
    x0, y0, w, h = CELL
    changed = 0
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            r, g, b, a = px[x, y]
            if a < 16 or max(abs(r - BACKDROP[0]), abs(g - BACKDROP[1]), abs(b - BACKDROP[2])) < 10:
                continue
            _, sat, val = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if sat > 0.30 or val < 0.12:
                continue
            px[x, y] = (*ramp(val * 1.15), a)
            changed += 1
    image.save(ATLAS, optimize=True)
    print(f"{ATLAS}: {changed} pixels recoloured")


if __name__ == "__main__":
    main()
