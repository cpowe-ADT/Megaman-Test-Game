"""Store sprite PNGs as palette images when they hold 256 colours or fewer. Lossless: every visible pixel is compared.

Usage: .venv/bin/python scripts/sprites/pack_png.py assets/sprites/bosses/*.png
"""
import io
import sys
from pathlib import Path

from PIL import Image

CLEAR = (0, 0, 0, 0)


def pixels(image):
    """RGBA pixels, with the unseen colour under fully clear ones dropped."""
    raw = image.convert("RGBA").tobytes()
    return [tuple(raw[i:i + 4]) if raw[i + 3] else CLEAR for i in range(0, len(raw), 4)]


def pack(data):
    """The smaller palette PNG for `data`, or None when it has too many colours or would not shrink."""
    source = Image.open(io.BytesIO(data))
    seen = pixels(source)
    colours = sorted(set(seen), key=lambda colour: (colour[3], colour))
    if len(colours) > 256:
        return None
    index = {colour: i for i, colour in enumerate(colours)}
    packed = Image.frombytes("P", source.size, bytes(index[colour] for colour in seen))
    packed.putpalette([channel for colour in colours for channel in colour[:3]])
    out = io.BytesIO()
    packed.save(out, "PNG", optimize=True, transparency=bytes(colour[3] for colour in colours))
    if pixels(Image.open(io.BytesIO(out.getvalue()))) != seen:
        raise ValueError("packing changed a pixel")
    return out.getvalue() if len(out.getvalue()) < len(data) else None


if __name__ == "__main__":
    for path in map(Path, sys.argv[1:]):
        before = path.read_bytes()
        after = pack(before)
        if after:
            path.write_bytes(after)
            print(f"{path}: {len(before)} -> {len(after)}")
