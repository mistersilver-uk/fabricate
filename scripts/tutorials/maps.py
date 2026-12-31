"""Draw the two plain maps the canvas tutorials walk over: a village green and a small region.

    python scripts/tutorials/maps.py
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

SIZE = (2000, 1200)


def ground(base, spread, seed):
    """A mottled ground colour, so no area reads as flat fill."""
    rng = random.Random(seed)
    small = Image.new("RGB", (SIZE[0] // 40, SIZE[1] // 40))
    small.putdata(
        [
            tuple(max(0, min(255, c + rng.randint(-spread, spread))) for c in base)
            for _ in range(small.width * small.height)
        ]
    )
    return small.resize(SIZE, Image.BICUBIC).filter(ImageFilter.GaussianBlur(6))


def shadowed(image, paint, offset=(8, 10), blur=8, strength=110):
    """Paint a shape with a soft shadow under it."""
    mask = Image.new("L", SIZE, 0)
    paint(ImageDraw.Draw(mask), strength)
    shade = Image.new("L", SIZE, 0)
    shade.paste(mask, offset)
    image.paste((12, 18, 14), mask=shade.filter(ImageFilter.GaussianBlur(blur)))


def tree(draw, x, y, r, rng, green=(62, 96, 58)):
    draw.ellipse((x - r + 6, y - r + 10, x + r + 6, y + r + 10), fill=(34, 52, 36))
    for scale, lift in ((1, 0), (0.72, 14), (0.42, 28)):
        s = r * scale
        dx, dy = rng.randint(-3, 3), rng.randint(-3, 3)
        draw.ellipse((x - s + dx, y - s + dy, x + s + dx, y + s + dy), fill=tuple(c + lift for c in green))


def path(draw, points, width, fill):
    draw.line(points, fill=fill, width=width, joint="curve")
    for x, y in points:
        draw.ellipse((x - width / 2, y - width / 2, x + width / 2, y + width / 2), fill=fill)


def house(image, box, roof, ridge):
    x0, y0, x1, y1 = box
    shadowed(image, lambda d, v: d.rectangle(box, fill=v), offset=(14, 18), blur=12, strength=150)
    draw = ImageDraw.Draw(image)
    draw.rectangle(box, fill=roof)
    middle = (y0 + y1) // 2
    draw.rectangle((x0, middle, x1, y1), fill=tuple(int(c * 0.82) for c in roof))
    for y in range(y0 + 14, y1, 18):
        draw.line((x0, y, x1, y), fill=tuple(int(c * 0.72) for c in roof), width=2)
    draw.line((x0 - 6, middle, x1 + 6, middle), fill=ridge, width=8)
    draw.rectangle(box, outline=(40, 30, 26), width=4)


def village():
    rng = random.Random(7)
    image = ground((92, 116, 74), 10, 1)
    draw = ImageDraw.Draw(image)
    dirt = (150, 126, 92)
    path(draw, [(-40, 760), (420, 720), (900, 640), (1420, 660), (2040, 600)], 96, dirt)
    path(draw, [(900, 640), (860, 400), (820, 260)], 70, dirt)
    path(draw, [(1420, 660), (1500, 860), (1560, 1000)], 60, dirt)
    # The smithy's yard, with its forge standing in the open air.
    draw.rounded_rectangle((640, 190, 1060, 470), 26, fill=(128, 118, 106))
    for x in range(660, 1050, 42):
        for y in range(206, 460, 36):
            shade = rng.randint(-10, 10)
            draw.rounded_rectangle(
                (x, y, x + 36, y + 30), 6, fill=(132 + shade, 124 + shade, 114 + shade)
            )
    house(image, (420, 150, 640, 420), (126, 72, 58), (92, 50, 42))
    house(image, (1180, 260, 1460, 470), (104, 92, 70), (76, 66, 50))
    house(image, (260, 860, 520, 1060), (112, 84, 62), (82, 60, 44))
    draw = ImageDraw.Draw(image)
    # A herb patch at the edge of the trees.
    draw.ellipse((1430, 900, 1720, 1120), fill=(70, 98, 60))
    for _ in range(90):
        a, d = rng.random() * math.tau, rng.random() ** 0.5
        x, y = 1575 + math.cos(a) * 125 * d, 1010 + math.sin(a) * 92 * d
        draw.ellipse((x - 9, y - 9, x + 9, y + 9), fill=(104, 142, 78))
        draw.ellipse((x - 4, y - 4, x + 4, y + 4), fill=rng.choice([(208, 160, 190), (226, 212, 150)]))
    spots = [(rng.randint(1740, 1990), rng.randint(720, 1190)) for _ in range(26)]
    spots += [(rng.randint(10, 230), rng.randint(20, 640)) for _ in range(20)]
    spots += [(rng.randint(1100, 1980), rng.randint(20, 170)) for _ in range(20)]
    spots += [(rng.randint(620, 1380), rng.randint(960, 1190)) for _ in range(16)]
    for x, y in sorted(spots, key=lambda spot: spot[1]):
        tree(draw, x, y, rng.randint(34, 58), rng)
    return image


def region():
    rng = random.Random(11)
    image = ground((186, 168, 128), 7, 2)
    draw = ImageDraw.Draw(image)
    draw.line([(1010, -20), (960, 240), (1060, 470), (980, 760), (1080, 1220)], fill=(98, 134, 150), width=44, joint="curve")
    path(draw, [(-20, 640), (430, 610), (1000, 620), (1500, 560), (2020, 600)], 16, (134, 108, 76))
    # Whispering woods to the west, and peaks to the east.
    woods = [(rng.gauss(430, 170), rng.gauss(560, 190)) for _ in range(150)]
    for x, y in sorted(woods, key=lambda spot: spot[1]):
        if 60 < x < 820 and 120 < y < 1060 and abs(y - 615) > 34:
            tree(draw, x, y, rng.randint(26, 40), rng, (76, 104, 66))
    peaks = [(rng.gauss(1540, 180), rng.gauss(560, 190)) for _ in range(46)]
    for x, y in sorted(peaks, key=lambda spot: spot[1]):
        if not (1180 < x < 1920 and 200 < y < 1040) or abs(y - 560) < 50:
            continue
        h = rng.randint(70, 130)
        draw.polygon([(x - h * 0.7, y), (x, y - h), (x + h * 0.7, y)], fill=(136, 124, 112))
        draw.polygon([(x, y - h), (x + h * 0.7, y), (x + h * 0.1, y)], fill=(102, 92, 84))
        draw.polygon([(x - h * 0.2, y - h * 0.7), (x, y - h), (x + h * 0.2, y - h * 0.7), (x, y - h * 0.6)], fill=(236, 236, 232))
    draw.rectangle((10, 10, SIZE[0] - 10, SIZE[1] - 10), outline=(112, 88, 60), width=8)
    return image


if __name__ == "__main__":
    target = Path(__file__).resolve().parents[2] / "tmp" / "maps"
    target.mkdir(parents=True, exist_ok=True)
    village().save(target / "map-village.webp", quality=82)
    region().save(target / "map-region.webp", quality=82)
