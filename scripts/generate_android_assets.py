"""Generate clean branded teal launcher icons and splash screen PNGs using pure stdlib."""
import math
import struct
import zlib
from pathlib import Path


def write_png(path: Path, width: int, height: int, rgba_bytes: bytes) -> None:
    def chunk(ctype: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(ctype + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", crc)

    raw_rows = bytearray()
    stride = width * 4
    for y in range(height):
        raw_rows.append(0)
        raw_rows.extend(rgba_bytes[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw_rows), 9))
        + chunk(b"IEND", b"")
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png)


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if v < lo else hi if v > hi else v


def blend(dst: tuple[int, int, int, int], src: tuple[int, int, int, int], alpha: float) -> tuple[int, int, int, int]:
    a = clamp(alpha)
    return (
        int(round(dst[0] * (1 - a) + src[0] * a)),
        int(round(dst[1] * (1 - a) + src[1] * a)),
        int(round(dst[2] * (1 - a) + src[2] * a)),
        255,
    )


def dist_to_segment(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    vx, vy = bx - ax, by - ay
    wx, wy = px - ax, py - ay
    c1 = vx * wx + vy * wy
    if c1 <= 0:
        return math.hypot(px - ax, py - ay)
    c2 = vx * vx + vy * vy
    if c2 <= c1:
        return math.hypot(px - bx, py - by)
    t = c1 / c2
    return math.hypot(px - (ax + t * vx), py - (ay + t * vy))


def rounded_rect_sdf(px: float, py: float, cx: float, cy: float, hw: float, hh: float, r: float) -> float:
    qx = abs(px - cx) - (hw - r)
    qy = abs(py - cy) - (hh - r)
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def render_icon(size: int, round_mask: bool = False, transparent_bg: bool = False) -> bytes:
    buf = bytearray(size * size * 4)
    c1 = (13, 148, 136)   # teal-600
    c2 = (15, 118, 110)   # teal-700
    white = (255, 255, 255, 255)
    soft_teal = (204, 251, 241, 255)  # teal-100

    cx = size / 2.0
    cy = size / 2.0
    aa = max(1.0, size / 96.0)

    # Book / card silhouette scale
    s = size * (0.48 if transparent_bg else 0.60)
    hw, hh = s * 0.44, s * 0.50
    corner = s * 0.14

    # Checkmark stroke inside the card
    ax, ay = cx - hw * 0.42, cy + hh * 0.02
    bx, by = cx - hw * 0.10, cy + hh * 0.34
    dx, dy = cx + hw * 0.46, cy - hh * 0.28
    stroke_r = max(1.8, size * (0.036 if transparent_bg else 0.044))

    for y in range(size):
        t = y / max(1, size - 1)
        bg = (
            int(c1[0] * (1 - t) + c2[0] * t),
            int(c1[1] * (1 - t) + c2[1] * t),
            int(c1[2] * (1 - t) + c2[2] * t),
            255,
        )
        for x in range(size):
            px, py = x + 0.5, y + 0.5
            idx = (y * size + x) * 4

            if transparent_bg:
                out = (0, 0, 0, 0)
            else:
                out = bg

            # Outer circle mask for round icon
            alpha_mult = 1.0
            if round_mask:
                rdist = math.hypot(px - cx, py - cy) - size * 0.48
                alpha_mult = clamp(0.5 - rdist / aa)
                if alpha_mult <= 0:
                    buf[idx : idx + 4] = bytes((0, 0, 0, 0))
                    continue

            # Subtle back card offset for stacked-flashcard motif
            d_back = rounded_rect_sdf(px, py, cx + hw * 0.16, cy - hh * 0.12, hw * 0.92, hh * 0.92, corner)
            a_back = clamp(0.5 - d_back / aa)
            if a_back > 0:
                if transparent_bg:
                    out = (204, 251, 241, int(round(a_back * 145)))
                else:
                    out = blend(out, soft_teal, a_back * 0.32)

            # Main white card
            d_card = rounded_rect_sdf(px, py, cx, cy + hh * 0.04, hw, hh, corner)
            a_card = clamp(0.5 - d_card / aa)
            if a_card > 0:
                if transparent_bg:
                    # blend white card over whatever is beneath
                    if out[3] == 0:
                        out = (255, 255, 255, int(round(a_card * 255)))
                    else:
                        out = blend(out, white, a_card)
                else:
                    out = blend(out, white, a_card)

                # Teal checkmark carved onto the white card
                dc1 = dist_to_segment(px, py, ax, ay + hh * 0.04, bx, by + hh * 0.04)
                dc2 = dist_to_segment(px, py, bx, by + hh * 0.04, dx, dy + hh * 0.04)
                d_check = min(dc1, dc2) - stroke_r
                a_check = clamp(0.5 - d_check / aa)
                if a_check > 0:
                    out = blend(out, (13, 148, 136, 255), a_check * a_card)

            if round_mask and not transparent_bg:
                buf[idx : idx + 4] = bytes((out[0], out[1], out[2], int(round(out[3] * alpha_mult))))
            else:
                buf[idx : idx + 4] = bytes(out)

    return bytes(buf)


def render_splash(width: int, height: int) -> bytes:
    buf = bytearray(width * height * 4)
    c_top = (15, 118, 110)    # teal-700
    c_bot = (17, 94, 89)      # teal-800
    icon_size = min(width, height) // 4
    icon = render_icon(icon_size, round_mask=False, transparent_bg=True)

    ox = (width - icon_size) // 2
    oy = (height - icon_size) // 2

    for y in range(height):
        t = y / max(1, height - 1)
        row_rgb = bytes(
            (
                int(c_top[0] * (1 - t) + c_bot[0] * t),
                int(c_top[1] * (1 - t) + c_bot[1] * t),
                int(c_top[2] * (1 - t) + c_bot[2] * t),
                255,
            )
        )
        row = row_rgb * width
        buf[y * width * 4 : (y + 1) * width * 4] = row

    for iy in range(icon_size):
        for ix in range(icon_size):
            si = (iy * icon_size + ix) * 4
            sa = icon[si + 3] / 255.0
            if sa <= 0:
                continue
            di = ((oy + iy) * width + (ox + ix)) * 4
            buf[di] = int(round(buf[di] * (1 - sa) + icon[si] * sa))
            buf[di + 1] = int(round(buf[di + 1] * (1 - sa) + icon[si + 1] * sa))
            buf[di + 2] = int(round(buf[di + 2] * (1 - sa) + icon[si + 2] * sa))
            buf[di + 3] = 255

    return bytes(buf)


def main() -> None:
    res = Path(__file__).resolve().parents[1] / "android" / "app" / "src" / "main" / "res"
    if not res.exists():
        raise FileNotFoundError(f"Android res directory not found: {res}")

    densities = {
        "mipmap-mdpi": (48, 108),
        "mipmap-hdpi": (72, 162),
        "mipmap-xhdpi": (96, 216),
        "mipmap-xxhdpi": (144, 324),
        "mipmap-xxxhdpi": (192, 432),
    }

    for folder, (icon_sz, fg_sz) in densities.items():
        d = res / folder
        write_png(d / "ic_launcher.png", icon_sz, icon_sz, render_icon(icon_sz))
        write_png(d / "ic_launcher_round.png", icon_sz, icon_sz, render_icon(icon_sz, round_mask=True))
        write_png(d / "ic_launcher_foreground.png", fg_sz, fg_sz, render_icon(fg_sz, transparent_bg=True))

    # Update adaptive icon background color to brand teal
    ic_bg = res / "values" / "ic_launcher_background.xml"
    ic_bg.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<resources>\n'
        '    <color name="ic_launcher_background">#0F766E</color>\n'
        '</resources>\n',
        encoding="utf-8",
    )

    # Generate splash drawables (portrait & landscape & default)
    splash_bytes = render_splash(720, 1280)
    write_png(res / "drawable" / "splash.png", 720, 1280, splash_bytes)
    for folder in res.iterdir():
        if folder.is_dir() and folder.name.startswith("drawable-port"):
            write_png(folder / "splash.png", 720, 1280, splash_bytes)
        elif folder.is_dir() and folder.name.startswith("drawable-land"):
            write_png(folder / "splash.png", 1280, 720, render_splash(1280, 720))

    print("Generated branded launcher icons and splash screens successfully.")


if __name__ == "__main__":
    main()
