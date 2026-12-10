"""Generates the extension icons (a white bookmark on a blue rounded square) as PNG files.

Uses only the Python standard library. Run from the repository root: python3 scripts/make-icons.py
"""

import struct
import zlib
from pathlib import Path

SIZES = (16, 32, 48, 128)
BACKGROUND = (9, 105, 218)
FOREGROUND = (255, 255, 255)
SUPERSAMPLE = 4


def coverage(x, y):
    """Returns (in_background, in_bookmark) for a point in unit coordinates (0..1)."""
    radius = 0.22
    cx = min(max(x, radius), 1 - radius)
    cy = min(max(y, radius), 1 - radius)
    in_background = (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2

    left, right, top, bottom, notch = 0.30, 0.70, 0.20, 0.82, 0.64
    in_bookmark = False
    if left <= x <= right and top <= y <= bottom:
        # V-shaped cut at the bottom edge.
        depth = (bottom - notch) * (1 - abs(x - 0.5) / ((right - left) / 2))
        in_bookmark = y <= bottom - depth
    return in_background, in_bookmark


def render(size):
    rows = []
    for py in range(size):
        row = bytearray([0])  # filter type: none
        for px in range(size):
            bg = fg = 0
            for sy in range(SUPERSAMPLE):
                for sx in range(SUPERSAMPLE):
                    x = (px + (sx + 0.5) / SUPERSAMPLE) / size
                    y = (py + (sy + 0.5) / SUPERSAMPLE) / size
                    in_bg, in_fg = coverage(x, y)
                    bg += in_bg
                    fg += in_bg and in_fg
            samples = SUPERSAMPLE ** 2
            alpha = bg / samples
            mix = fg / bg if bg else 0
            color = [round(b + (f - b) * mix) for b, f in zip(BACKGROUND, FOREGROUND)]
            row += bytes(color + [round(alpha * 255)])
        rows.append(bytes(row))
    return png(size, size, b"".join(rows))


def png(width, height, raw):
    def chunk(kind, data):
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    header = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def main():
    out = Path("icons")
    out.mkdir(exist_ok=True)
    for size in SIZES:
        (out / f"icon{size}.png").write_bytes(render(size))


if __name__ == "__main__":
    main()
