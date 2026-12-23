#!/usr/bin/env python3
"""Draw the printed blue band behind "Past events" on the home page.

    python3 -m pip install pillow numpy
    python3 scripts/print-band.py

Writes public/print: the blue paper tile, its rough edge, the ink shapes and
the event prints. Each ink shape is a strip of four drawings of the same thing,
which the page steps through. The exports carry no metadata.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path("public/print")
EVENTS = Path("public/assets/events")
BLUE = np.array([6, 82, 222])
FRAMES = 4


def noise(shape, scale, seed):
    """Smooth noise from 0 to 1 that tiles, with features about `scale` pixels wide."""
    h, w = shape
    white = np.random.default_rng(seed).normal(size=shape)
    fy, fx = np.fft.fftfreq(h)[:, None], np.fft.fftfreq(w)[None]
    soft = np.fft.ifft2(
        np.fft.fft2(white) * np.exp(-((fx**2 + fy**2) * (scale * 2) ** 2))
    ).real
    return soft.argsort(axis=None).argsort().reshape(shape) / soft.size


def paper(size=640):
    s = (size, size)
    fiber = 0.5 * noise(s, 1.1, 1) + 0.3 * noise(s, 3, 2) + 0.2 * noise(s, 9, 3)
    fiber = (fiber - fiber.mean()) / fiber.std()
    tint = np.array([13, 17, 15])
    tile = BLUE + fiber[..., None] * tint
    Image.fromarray(tile.clip(0, 255).astype("uint8")).save(
        OUT / "paper.webp", "WEBP", quality=62, method=6
    )


def curve(points, steps=14):
    p = np.array(points, float)
    n = len(p)
    out = []
    for i in range(n):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % n], p[(i + 2) % n]
        for t in np.linspace(0, 1, steps, endpoint=False):
            out.append(
                0.5
                * (
                    2 * b
                    + (c - a) * t
                    + (2 * a - 5 * b + 4 * c - d) * t * t
                    + (3 * b - a - 3 * c + d) * t**3
                )
            )
    return [tuple(q) for q in out]


# Each drawing is a list of (fill, points, smooth) on a 100 by 100 sheet.
SPADE = [
    (1, [(50, 6), (62, 24), (82, 42), (91, 58), (84, 73), (69, 76), (57, 68),
         (43, 68), (31, 76), (16, 73), (9, 58), (18, 42), (38, 24)], True),
    (1, [(46, 60), (54, 60), (56, 78), (66, 93), (34, 93), (44, 78)], False),
]
BOWTIE = [
    (1, [(8, 24), (13, 21), (17, 25), (22, 22), (30, 28), (42, 40), (50, 43),
         (58, 40), (70, 28), (78, 22), (83, 25), (88, 21), (92, 24), (94, 50),
         (91, 77), (87, 80), (82, 76), (77, 79), (70, 72), (58, 60), (50, 57),
         (42, 60), (30, 72), (22, 78), (17, 75), (13, 80), (8, 76), (5, 50)], True),
    (0, [(40, 48), (60, 46.5), (60, 48), (40, 49.6)], False),
    (0, [(41, 52.5), (59, 51), (59, 52.4), (41, 54)], False),
]
BOAT = [
    (1, [(3, 60), (95, 54), (88, 74), (80, 79), (16, 80), (9, 74)], False),
    (1, [(14, 44), (80, 41), (84, 56), (13, 60)], False),
    (1, [(24, 30), (64, 28), (70, 43), (22, 45)], False),
    (1, [(36, 12), (47, 11.5), (49, 30), (35, 31)], False),
    *[(0, [(x, 47.5), (x + 5, 47.2), (x + 5, 52), (x, 52.4)], False)
      for x in (20, 29, 38, 47, 56, 65)],
    *[(0, [(x, 34), (x + 6, 33.7), (x + 6, 39), (x, 39.3)], False) for x in (29, 40, 51)],
]

def warp(mask, seed, reach):
    h, w = mask.shape
    y, x = np.mgrid[:h, :w]
    for scale, share in ((26, 1), (5, 0.35)):
        dx = (noise(mask.shape, scale, seed) - 0.5) * 2 * reach * share
        dy = (noise(mask.shape, scale, seed + 50) - 0.5) * 2 * reach * share
        x = x + dx
        y = y + dy
    return mask[y.round().astype(int).clip(0, h - 1), x.round().astype(int).clip(0, w - 1)]


def ink(name, drawing, size, color, wear, seed):
    sheet = Image.new("L", (size, size))
    draw = ImageDraw.Draw(sheet)
    for fill, points, smooth in drawing:
        points = [(x * size / 100, y * size / 100) for x, y in points]
        draw.polygon(curve(points) if smooth else points, fill=255 * fill)
    mask = np.asarray(sheet, float) / 255
    s = mask.shape
    # Where the block took less ink. This stays put, so the redraws read as one print.
    dry = noise(s, size / 9, seed)
    strip = np.zeros((size, size * FRAMES))
    for f in range(FRAMES):
        speck = 0.6 * noise(s, 2.2, seed + 7) + 0.4 * noise(s, 2.2, seed + 300 + f)
        crumb = noise(s, 7, seed + 9)
        bare = 0.5 * speck + 0.5 * crumb < wear * (0.15 + 1.5 * dry**2)
        strip[:, f * size : (f + 1) * size] = warp(mask, seed + 400 + f * 100, size / 150) * ~bare
    save_ink(name, strip, color, 0.7)


def edge(width=1600, height=72):
    """White that eats into the top of the blue, like the end of a roller's ink."""
    s = (height, width)
    line = 6 + 20 * noise((1, width), 90, 4)[0] + 9 * noise((1, width), 9, 5)[0]
    y = np.arange(height)[:, None]
    depth = y - line
    speck = 0.6 * noise(s, 1.6, 6) + 0.4 * noise(s, 5, 8)
    white = (depth < 0) | (speck < 0.5 * np.exp(-np.maximum(depth, 0) / 9))
    save_ink("edge", white, (255, 255, 255), 0.6)


BUBBLE = [(16, 9), (34, 4), (56, 6), (78, 3), (91, 14), (97, 36), (96, 58), (88, 77),
          (70, 83), (50, 81), (34, 84), (29, 90), (19, 99), (6, 99), (14, 88),
          (13, 79), (5, 64), (3, 42), (7, 22)]


def button(width=440, height=196):
    """The RSVP bubble, drawn four times, and the drops a press throws out."""
    sheet = Image.new("L", (width, height))
    points = [(x * width / 100, y * height / 100) for x, y in BUBBLE]
    ImageDraw.Draw(sheet).polygon(curve(points), fill=255)
    mask = np.asarray(sheet, float) / 255
    # Print the middle solid so the word on top stays easy to read.
    rim = 1 - np.asarray(sheet.filter(ImageFilter.GaussianBlur(9)), float) / 255
    strip = np.zeros((height, width * FRAMES))
    for f in range(FRAMES):
        speck = 0.7 * noise(mask.shape, 1.8, 70) + 0.3 * noise(mask.shape, 1.8, 71 + f)
        bare = speck < rim * 0.7 * noise(mask.shape, 26, 80)
        strip[:, f * width : (f + 1) * width] = warp(mask, 500 + f * 100, 5) * ~bare
    save_ink("bubble", strip, (0, 0, 0), 0.8)

    rng = np.random.default_rng(12)
    drops = Image.new("L", (width * 3 // 2, height * 2))
    draw = ImageDraw.Draw(drops)
    for angle in np.linspace(0, 2 * np.pi, 34, endpoint=False):
        angle += rng.normal(0, 0.09)
        far = 0.76 + 0.2 * rng.random()
        r = rng.choice([3, 4, 6, 10], p=[0.35, 0.3, 0.25, 0.1])
        x = drops.width / 2 * (1 + far * np.cos(angle))
        y = drops.height / 2 * (1 + far * np.sin(angle) * 0.92)
        draw.ellipse((x - r * 1.3, y - r, x + r * 1.3, y + r), fill=255)
    save_ink("drops", warp(np.asarray(drops, float) / 255, 90, 7), (0, 0, 0), 0.8)


def save_ink(name, mask, color, soften):
    alpha = Image.fromarray((mask * 255).astype("uint8")).filter(
        ImageFilter.GaussianBlur(soften)
    )
    art = Image.new("RGBA", alpha.size, color + (0,))
    art.putalpha(alpha)
    art.save(OUT / f"{name}.webp", "WEBP", quality=70, alpha_quality=60, method=6)


def rich(a):
    """Deeper contrast and color for a photo that already has the film look."""
    light = (a @ np.array([0.2126, 0.7152, 0.0722]))[..., None]
    color = a - light
    low, high = np.percentile(light, [0.3, 99.7])
    deep = np.clip((light - low) / (high - low), 0, 1)
    deep = 0.03 + 0.95 * (0.65 * deep + 0.35 * deep * deep * (3 - 2 * deep))
    follow = (0.35 + 0.65 * deep / (light + 1e-3)).clip(0.7, 1.35)
    return np.clip(deep + color * 1.22 * follow, 0, 1)


# Name, source and crop, as shares of the photo: left, top, right, bottom.
MIXER = "mu0akf9q-nyc-healthcare-builders-rooftop-mixer"
TQ = "7z6dr7uw-tq-ventures-dinner"
PRINTS = [
    ("rooftop", f"{MIXER}/IMG_8176.webp", (0, 0.18, 1, 0.98)),
    ("poker", "31s59mlz-pizza-poker-board-games-with-pareto/IMG_7949.webp", (0.12, 0.22, 1, 0.88)),
    ("flash", f"{TQ}/B41C345C-79E7-4684-82E9-4ACA06AB73FD_1_201_a.webp", (0, 0.18, 1, 1)),
    ("pasta", "jxxvlz64-firstmark-rho-pasta-making/01.webp", (0.04, 0, 0.92, 1)),
    ("talk", f"{TQ}/33220059-9881-4EA8-B53C-0ED5FAB7F9AB_1_201_a.webp", (0.1, 0.25, 1, 1)),
    ("sundaes", f"{MIXER}/IMG_8178.webp", (0, 0.05, 1, 1)),
]


def prints(height=840):
    for name, source, (left, top, right, bottom) in PRINTS:
        photo = Image.open(EVENTS / source).convert("RGB")
        w, h = photo.size
        photo = photo.crop((int(left * w), int(top * h), int(right * w), int(bottom * h)))
        if photo.height > height:
            size = (round(photo.width * height / photo.height), height)
            photo = photo.resize(size, Image.Resampling.LANCZOS)
        a = rich(np.asarray(photo, float) / 255)
        Image.fromarray((a * 255).round().astype("uint8")).save(
            OUT / f"{name}.webp", "WEBP", quality=80, method=6
        )
        print(name, photo.size)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    paper()
    edge()
    button()
    prints()
    ink("spade", SPADE, 640, (0, 0, 0), 0.42, 11)
    ink("bowtie", BOWTIE, 640, (255, 255, 255), 0.4, 23)
    ink("boat", BOAT, 720, (0, 0, 0), 0.36, 35)
