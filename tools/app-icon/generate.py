"""Draw the Adwam logo, a bell with a crescent cut out, and write every icon file.

The geometry lives here once. Coordinates are on a 1024 grid, where the mark
spans x 221-802 and y 195-829, centred on (511.5, 512).
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "apps/mobile/assets"
TILE = "#8FCBB0"
MARK = "#0D2A20"
WHITE = "#FFFFFF"
CENTRE = (511.5, 512)
HEIGHT = 634

KNOB = (511.5, 252, 56.5)
CLAPPER = (511.5, 746, 83)
OUTER = (516, 500, 144)
INNER = (576, 460, 114)


def mirror(point):
    return (1023 - point[0], point[1])


def circle_points(cx, cy, r, start, end, steps=96):
    return [(cx + r * math.cos(a), cy + r * math.sin(a))
            for a in (start + (end - start) * i / steps for i in range(steps + 1))]


def cubic(p0, p1, p2, p3, steps=48):
    return [tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d
                  for a, b, c, d in zip(p0, p1, p2, p3))
            for t in (i / steps for i in range(steps + 1))]


# The left side of the bell, from the bottom of the lip up to the knob's neck.
LEFT = [
    ((262, 743), (238, 743), (221, 722), (221, 700)),
    ((221, 700), (221, 682), (234, 664), (253, 650)),
    ((253, 650), (283, 622), (300, 585), (302, 540)),
    ((302, 540), (302, 520), (303, 490), (303, 470)),
    ((303, 470), (303, 360), (380, 285), (455, 266)),
]


def crescent_tips():
    (x1, y1, r1), (x2, y2, r2) = OUTER, INNER
    d = math.dist((x1, y1), (x2, y2))
    a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
    h = math.sqrt(r1 * r1 - a * a)
    ux, uy = (x2 - x1) / d, (y2 - y1) / d
    px, py = x1 + a * ux, y1 + a * uy
    return (px + h * uy, py - h * ux), (px - h * uy, py + h * ux)


def outline():
    """The bell's outer edge as one polygon, clockwise from the bottom left."""
    points = []
    for segment in LEFT:
        points += cubic(*segment)
    kx, ky, kr = KNOB
    points += [(455, ky)] + circle_points(kx, ky, kr, math.pi, 2 * math.pi)
    for segment in reversed(LEFT):
        points += cubic(*[mirror(p) for p in reversed(segment)])
    cx, cy, cr = CLAPPER
    lift = math.asin((cy - 743) / cr)
    points += circle_points(cx, cy, cr, -lift, math.pi + lift)
    return points


def crescent():
    top, bottom = crescent_tips()
    (x1, y1, r1), (x2, y2, r2) = OUTER, INNER
    angle = lambda c, p: math.atan2(p[1] - c[1], p[0] - c[0])
    a0, a1 = angle((x1, y1), top), angle((x1, y1), bottom)
    outer = circle_points(x1, y1, r1, a0, a1 - 2 * math.pi if a1 > a0 else a1)
    b0, b1 = angle((x2, y2), bottom), angle((x2, y2), top)
    inner = circle_points(x2, y2, r2, b0, b1 if b1 > b0 else b1 + 2 * math.pi)
    return outer + inner


def svg_path():
    fmt = lambda p: f"{p[0]:.1f} {p[1]:.1f}"
    start = LEFT[0][0]
    d = [f"M{fmt(start)}"]
    d += [f"C{fmt(b)} {fmt(c)} {fmt(e)}" for _, b, c, e in LEFT]
    kx, ky, kr = KNOB
    d += [f"L455 {ky:g}", f"A{kr:g} {kr:g} 0 0 1 568 {ky:g}", f"L{fmt(mirror(LEFT[-1][3]))}"]
    d += [f"C{fmt(mirror(c))} {fmt(mirror(b))} {fmt(mirror(a))}" for a, b, c, _ in reversed(LEFT)]
    cx, cy, cr = CLAPPER
    half = math.sqrt(cr * cr - (cy - 743) ** 2)
    d += [f"L{cx + half:.1f} 743", f"A{cr:g} {cr:g} 0 1 1 {cx - half:.1f} 743", "Z"]
    top, bottom = crescent_tips()
    d += [f"M{fmt(top)}", f"A{OUTER[2]:g} {OUTER[2]:g} 0 1 0 {fmt(bottom)}",
          f"A{INNER[2]:g} {INNER[2]:g} 0 1 1 {fmt(top)}", "Z"]
    return "".join(d)


def render(size, height, colour, background=None, supersample=4):
    """Draw the mark `height` (a fraction of the canvas) tall, centred."""
    big = size * supersample
    scale = big * height / HEIGHT
    place = lambda pts: [((x - CENTRE[0]) * scale + big / 2, (y - CENTRE[1]) * scale + big / 2) for x, y in pts]
    mask = Image.new("L", (big, big), 0)
    draw = ImageDraw.Draw(mask)
    draw.polygon(place(outline()), fill=255)
    draw.polygon(place(crescent()), fill=0)
    mask = mask.resize((size, size), Image.LANCZOS)
    if background:
        image = Image.new("RGB", (size, size), background)
        image.paste(Image.new("RGB", (size, size), colour), (0, 0), mask)
        return image
    image = Image.new("RGBA", (size, size), colour)
    image.putalpha(mask)
    return image


def main():
    full = HEIGHT / 1024
    # Android shows the middle 72 dp of the 108 dp adaptive layers, so the mark
    # is scaled by 0.7 to look as it does on the full-bleed icon.
    adaptive = full * 0.7
    render(1024, full, MARK, TILE).save(ASSETS / "icon.png", optimize=True)
    render(1024, adaptive, MARK).save(ASSETS / "icon-foreground.png", optimize=True)
    render(1024, adaptive, WHITE).save(ASSETS / "icon-monochrome.png", optimize=True)
    # Status bar icons are 24 dp with a 2 dp margin.
    render(480, 20 / 24, WHITE).save(ASSETS / "notification-icon.png", optimize=True)
    render(512, full, MARK, TILE).save(ROOT / "docs/release/android/assets/play-icon.png", optimize=True)
    # The splash shows these on the tile colour, or on the dark theme's paper.
    render(1024, 0.96, MARK).save(ASSETS / "splash-icon.png", optimize=True)
    render(1024, 0.96, TILE).save(ASSETS / "splash-icon-dark.png", optimize=True)
    path = svg_path()
    (ASSETS / "logo.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">'
        f'<rect width="1024" height="1024" rx="232" fill="{TILE}"/>'
        f'<path fill="{MARK}" fill-rule="evenodd" d="{path}"/></svg>\n', encoding="utf-8", newline="\n")
    (ROOT / "apps/mobile/src/icons/logo.generated.ts").write_text(
        "// Generated by tools/app-icon/generate.py. Don't edit by hand.\n"
        f"export const logoViewBox = '194.5 195 634 634';\nexport const logoPath = '{path}';\n", encoding="utf-8", newline="\n")
    print("wrote the icons, logo.svg and logo.generated.ts")


if __name__ == "__main__":
    main()
