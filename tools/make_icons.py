"""Genera los iconos PNG de Capil sin dependencias externas.

Uso: python tools/make_icons.py
Salida: icons/icon-192.png, icons/icon-512.png, icons/maskable-512.png
"""
import math
import os
import struct
import zlib

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "icons")

# Paleta
BG_A = (10, 26, 36)
BG_B = (8, 13, 24)
BG_C = (13, 8, 32)
NEON_TOP = (125, 238, 251)
NEON_MID = (34, 211, 238)
NEON_BOT = (124, 58, 237)
GLOW = (34, 211, 238)


def lerp(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def gradient_bg(x, y, size):
    t = (x / size + y / size) / 2
    if t < 0.55:
        c = lerp(BG_A, BG_B, t / 0.55)
    else:
        c = lerp(BG_B, BG_C, (t - 0.55) / 0.45)
    # resplandor radial superior
    gx, gy = size * 0.5, size * 0.32
    d = math.hypot(x - gx, y - gy) / (size * 0.75)
    glow = max(0.0, 1.0 - d) ** 2 * 0.30
    return tuple(min(255.0, c[i] + GLOW[i] * glow) for i in range(3))


def in_rounded_rect(x, y, size, radius):
    if radius <= 0:
        return True
    cx = min(max(x, radius), size - radius)
    cy = min(max(y, radius), size - radius)
    return math.hypot(x - cx, y - cy) <= radius


CX, CY, R = 256.0, 300.0, 118.0
APEX, NECK, BOTTOM = 96.0, 240.0, 418.0
NECK_W = (R ** 2 - (NECK - CY) ** 2) ** 0.5


def droplet_cov(x, y, scale):
    """Gota de agua: cono suave sobre cuerpo circular, en espacio 512."""
    x = 256.0 + (x - 256.0) / scale
    y = 256.0 + (y - 256.0) / scale

    if NECK <= y <= BOTTOM and (x - CX) ** 2 + (y - CY) ** 2 <= R * R:
        return True
    if APEX <= y < NECK:
        w = NECK_W * ((y - APEX) / (NECK - APEX)) ** 0.85
        if abs(x - CX) <= w:
            return True
    return False


def droplet_color(x, y, scale):
    yy = 256.0 + (y - 256.0) / scale
    t = max(0.0, min(1.0, (yy - APEX) / (BOTTOM - APEX)))
    if t < 0.5:
        col = lerp(NEON_TOP, NEON_MID, t / 0.5)
    else:
        col = lerp(NEON_MID, NEON_BOT, (t - 0.5) / 0.5)
    # brillo suave arriba a la izquierda
    hx = 256.0 + (x - 256.0) / scale
    d = math.hypot((hx - 216.0) / 52.0, (yy - 268.0) / 40.0)
    if d < 1.0:
        k = (1.0 - d) ** 2 * 0.35
        col = lerp(col, (235, 253, 255), k)
    return col


def build(size, radius_ratio, droplet_scale):
    radius = size * radius_ratio
    ss = 3  # supermuestreo
    rows = []
    for py in range(size):
        row = bytearray()
        for px in range(size):
            acc = [0.0, 0.0, 0.0, 0.0]
            for sy in range(ss):
                for sx in range(ss):
                    x = px + (sx + 0.5) / ss
                    y = py + (sy + 0.5) / ss
                    if not in_rounded_rect(x, y, size, radius):
                        continue
                    bg = gradient_bg(x, y, size)
                    if droplet_cov(x, y, droplet_scale):
                        dc = droplet_color(x, y, droplet_scale)
                        acc[0] += dc[0]
                        acc[1] += dc[1]
                        acc[2] += dc[2]
                    else:
                        acc[0] += bg[0]
                        acc[1] += bg[1]
                        acc[2] += bg[2]
                    acc[3] += 255.0
            n = ss * ss
            a = acc[3] / n
            if a <= 0:
                row += bytes((0, 0, 0, 0))
            else:
                # color medio ponderado por cobertura
                covered = acc[3] / 255.0
                row += bytes((
                    int(round(acc[0] / covered)),
                    int(round(acc[1] / covered)),
                    int(round(acc[2] / covered)),
                    int(round(a)),
                ))
        rows.append(bytes(row))

    raw = b"".join(b"\x00" + r for r in rows)
    comp = zlib.compress(raw, 9)

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr)
            + chunk(b"IDAT", comp) + chunk(b"IEND", b""))


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    targets = [
        ("icon-192.png", 192, 0.2266, 1.0),
        ("icon-512.png", 512, 0.2266, 1.0),
        ("maskable-512.png", 512, 0.0, 0.72),
    ]
    for name, size, rr, ds in targets:
        path = os.path.join(OUT_DIR, name)
        with open(path, "wb") as fh:
            fh.write(build(size, rr, ds))
        print("ok", path, os.path.getsize(path), "bytes")


if __name__ == "__main__":
    main()
