"""Frame raw emulator captures as Google Play phone screenshots.

Each capture is a full 20:9 phone screen (1080 x 2400). Play's recommendation
formats need 9:16 portrait images, so the whole screen is scaled into a
1080 x 1920 canvas under a short caption. Play advises against device frames,
so the screen sits on the brand background as a rounded card.
"""

import argparse
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
FONTS = ROOT / "node_modules/@expo-google-fonts"
OUTPUT = ROOT / "docs/release/android/assets"

# Output name, raw capture name, caption. Captions stay under 20% of the image
# and avoid ranking claims and calls to action, as Play's guidelines ask.
SHOTS = [
    ("01-today.png", "today-friday.png", "Today’s Sunnah, timed\nto your prayers"),
    ("02-upcoming.png", "upcoming.png", "The next 60 days\nat a glance"),
    ("03-detail.png", "detail.png", "What to do, when,\nand its source"),
    ("04-reminders.png", "reminders.png", "Choose how each\nreminder reaches you"),
    ("05-notification.png", "notification.png", "A reminder the evening\nbefore each Sunnah fast"),
    ("06-rain.png", "today-rain.png", "A reminder when\nrain is on the way"),
    ("07-fasts.png", "white-days.png", "Keep track of\nvoluntary fasts"),
    ("08-ramadan-dark.png", "last-ten-dark.png", "Ramadan and the\nlast ten nights"),
]

W, H = 1080, 1920
BACKGROUND = "#174536"
CIRCLE = "#1C4E3D"
RING = "#2A604D"
GOLD = "#D9B66E"
CREAM = "#F6F1E7"

SCREEN_TOP = 356
SCREEN_BOTTOM = 1876
CORNER = 50


def font(path, size):
    return ImageFont.truetype(str(FONTS / path), size)


def rounded_mask(size, radius):
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius, fill=255)
    return mask


def frame(capture, caption):
    canvas = Image.new("RGB", (W, H), BACKGROUND)
    draw = ImageDraw.Draw(canvas)
    draw.ellipse((540 - 780, 1260 - 780, 540 + 780, 1260 + 780), fill=CIRCLE)
    draw.ellipse((540 - 900, 1260 - 900, 540 + 900, 1260 + 900), outline=RING, width=2)

    draw.rounded_rectangle((W // 2 - 32, 92, W // 2 + 32, 97), 2, fill=GOLD)
    headline = font("source-serif-4/700Bold/SourceSerif4_700Bold.ttf", 62)
    draw.multiline_text((W // 2, 132), caption, font=headline, fill=CREAM, anchor="ma", align="center", spacing=14)

    height = SCREEN_BOTTOM - SCREEN_TOP
    width = round(capture.width * height / capture.height)
    screen = capture.convert("RGB").resize((width, height), Image.LANCZOS)
    left = (W - width) // 2
    mask = rounded_mask(screen.size, CORNER)

    shadow = Image.new("L", (W, H), 0)
    shadow.paste(mask, (left, SCREEN_TOP + 16))
    shadow = shadow.filter(ImageFilter.GaussianBlur(28)).point(lambda value: value * 45 // 100)
    canvas.paste(Image.new("RGB", (W, H), "#08130F"), (0, 0), shadow)

    canvas.paste(screen, (left, SCREEN_TOP), mask)
    edge = ImageChops.subtract(mask, mask.filter(ImageFilter.MinFilter(5)))
    canvas.paste(Image.new("RGB", screen.size, "#FFFFFF"), (left, SCREEN_TOP), edge.point(lambda value: value * 16 // 100))
    return canvas


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("raw", type=Path, help="folder of 1080 x 2400 captures")
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    for name, raw, caption in SHOTS:
        path = args.raw / raw
        if not path.is_file():
            print(f"skipped {name}: no {raw}")
            continue
        frame(Image.open(path), caption).save(args.output / name, optimize=True)
        print(f"wrote {name}")


if __name__ == "__main__":
    main()
