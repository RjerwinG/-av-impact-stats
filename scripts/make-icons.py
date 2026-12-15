#!/usr/bin/env python3
"""Draw home-screen icons with a small PNG writer. No third-party packages."""

import math
import struct
import zlib
from pathlib import Path

OUT = Path("/agent/repos/tmp-3554c5f9b1617e3c/public/icons")

NAVY = (16, 36, 63)
WHITE = (248, 250, 252)
SEAM = (30, 64, 128)
ORANGE = (249, 115, 22)

FONT = {
    "A": [
        "0011100",
        "0100010",
        "0100010",
        "0111110",
        "0100010",
        "0100010",
        "0100010",
        "0100010",
    ],
    "V": [
        "1000001",
        "1000001",
        "1000001",
        "0100010",
        "0100010",
        "0010100",
        "0010100",
        "0001000",
    ],
}


def blend(dst, src, cover):
    if cover <= 0:
        return dst
    if cover >= 1:
        return src
    return tuple(int(dst[i] + (src[i] - dst[i]) * cover) for i in range(3))


def draw(size, inset):
    pixels = [NAVY[:] if False else NAVY for _ in range(size * size)]
    pixels = [NAVY for _ in range(size * size)]
    cx = size / 2
    cy = size * (0.40 + inset * 0.02)
    radius = size * (0.30 - inset * 0.08)
    stroke = max(2.2, size * 0.012)

    def setpx(x, y, color, cover=1.0):
        if x < 0 or y < 0 or x >= size or y >= size:
            return
        i = y * size + x
        pixels[i] = blend(pixels[i], color, cover)

    for y in range(size):
        for x in range(size):
            px = x + 0.5
            py = y + 0.5
            dist = math.hypot(px - cx, py - cy)
            cover = max(0.0, min(1.0, (radius + 0.8 - dist)))
            if cover <= 0:
                continue
            nx = (px - cx) / radius
            ny = (py - cy) / radius
            color = WHITE
            band = stroke / radius
            left = -0.58 + 0.22 * ny * ny
            right = 0.58 - 0.22 * ny * ny
            seam = min(abs(ny), abs(nx - left), abs(nx - right))
            if seam < band:
                color = SEAM
            # Orange lower crescent, kept inside the ball.
            if ny > 0.62:
                color = ORANGE if seam >= band else (180, 60, 10)
            setpx(x, y, color, cover)

    text = "AV"
    cell = max(2, int(size * (0.028 - inset * 0.006)))
    gap = cell * 2
    letter_w = 7 * cell
    block_w = letter_w * 2 + gap
    block_h = 8 * cell
    origin_x = int(cx - block_w / 2)
    origin_y = int(size * (0.74 - inset * 0.04))
    # Keep the wordmark inside the canvas and clear of the ball.
    origin_y = min(origin_y, size - block_h - int(size * 0.06))
    for li, ch in enumerate(text):
        glyph = FONT[ch]
        gx = origin_x + li * (letter_w + gap)
        for row, bits in enumerate(glyph):
            for col, bit in enumerate(bits):
                if bit != "1":
                    continue
                for dy in range(cell):
                    for dx in range(cell):
                        setpx(gx + col * cell + dx, origin_y + row * cell + dy, ORANGE, 1)

    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            r, g, b = pixels[y * size + x]
            raw.extend((r, g, b, 255))
    return raw


def chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path, size, inset):
    raw = draw(size, inset)
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)
    print(path.name, len(png))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    write_png(OUT / "icon-192.png", 192, 0.0)
    write_png(OUT / "icon-512.png", 512, 0.0)
    write_png(OUT / "icon-512-maskable.png", 512, 0.18)
    write_png(OUT / "apple-touch-icon.png", 180, 0.0)


if __name__ == "__main__":
    main()
