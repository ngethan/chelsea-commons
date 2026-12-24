#!/usr/bin/env python3
"""Draw the printed blue band behind "Past events" on the home page.

    python3 -m pip install pillow numpy
    python3 scripts/print-band.py

Writes public/print: the blue paper tile, its rough edge, the ink shapes and
the event prints. Also writes the home contact sheet to public/roll. Each ink
shape is a strip of four drawings. The exports carry no metadata.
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


# Points on a 100 by 100 sheet: a cut form, and the patch a dry sponge left round it.
# Both run off the right of the sheet, where the page crops them.
ARCH = (
    [(22, 88), (15, 74), (17, 55), (27, 33), (45, 17), (68, 9), (90, 12), (112, 8),
     (112, 47), (94, 44), (77, 40), (62, 46), (53, 59), (53, 73), (47, 86), (34, 92)],
    [(32, 26), (60, 0), (112, -8), (112, 84), (86, 74), (74, 84), (60, 76), (54, 86), (26, 90), (9, 76), (14, 50)],
)
DRIFT = (
    [(22, 60), (33, 46), (50, 47), (58, 34), (74, 27), (86, 36), (84, 52), (96, 60),
     (112, 56), (112, 86), (92, 82), (78, 89), (62, 80), (44, 86), (27, 79)],
    [(6, 66), (26, 40), (48, 30), (66, 12), (90, 10), (112, 30), (112, 98), (60, 98), (24, 92)],
)


def warp(mask, seed, reach):
    h, w = mask.shape
    y, x = np.mgrid[:h, :w]
    for scale, share in ((26, 1), (5, 0.35)):
        dx = (noise(mask.shape, scale, seed) - 0.5) * 2 * reach * share
        dy = (noise(mask.shape, scale, seed + 50) - 0.5) * 2 * reach * share
        x = x + dx
        y = y + dy
    return mask[y.round().astype(int).clip(0, h - 1), x.round().astype(int).clip(0, w - 1)]


def filled(points, size):
    sheet = Image.new("L", (size, size))
    draw = ImageDraw.Draw(sheet)
    draw.polygon([(x * size / 100, y * size / 100) for x, y in curve(points)], fill=255)
    return sheet


def ink(name, shape, color, flecks, seed, size=760):
    """A solid form that breaks up into speckle, with flecks of a second ink."""
    form, patch = (filled(points, size) for points in shape)
    solid = np.asarray(form, float) / 255
    # Thick in the middle of the patch, thinning to nothing past its edge.
    cloud = np.asarray(patch.filter(ImageFilter.GaussianBlur(size / 14)), float) / 255
    s = solid.shape
    # Fade before the sheet ends, or the speckle stops in a straight line.
    y = np.arange(size)[:, None] / size
    cloud = cloud * np.clip(np.minimum(y, 1 - y) / 0.12, 0, 1)
    # Where the block took less ink. This stays put, so the redraws read as one print.
    dry = 0.5 * noise(s, size / 6, seed) + 0.3 * noise(s, size / 22, seed + 1)
    dry += 0.2 * noise(s, size / 50, seed + 2)
    crumb = 0.5 * noise(s, 3.2, seed + 9) + 0.3 * noise(s, 11, seed + 10)
    strip = np.zeros((size, size * FRAMES))
    light = np.zeros_like(strip)
    for f in range(FRAMES):
        speck = crumb + 0.14 * noise(s, 1.8, seed + 7) + 0.06 * noise(s, 1.8, seed + 300 + f)
        bare = speck < 1.4 * dry**2.4
        sponge = speck < 0.72 * cloud**1.5 * (0.25 + 0.75 * noise(s, size / 18, seed + 20))
        frame = slice(f * size, (f + 1) * size)
        strip[:, frame] = np.maximum(warp(solid, seed + 400 + f * 100, size / 170) * ~bare, sponge)
        chip = 0.8 * noise(s, 3.2, seed + 60) + 0.2 * noise(s, 2.4, seed + 600 + f)
        light[:, frame] = chip > 1 - 0.16 * cloud * noise(s, size / 12, seed + 61)
    alpha = np.maximum(strip, light)
    # A gap between frames, or a sliver of one shows beside the next.
    alpha[:, np.arange(size * FRAMES) % size >= size - 4] = 0
    art = np.dstack([color + (np.array(flecks) - color) * light[..., None], alpha * 255])
    Image.fromarray(art.astype("uint8")).filter(ImageFilter.GaussianBlur(0.6)).save(
        OUT / f"{name}.webp", "WEBP", quality=40, alpha_quality=20, method=6
    )


def edge(width=1600, height=72):
    """White that eats into the top of the blue, like the end of a roller's ink."""
    s = (height, width)
    line = 6 + 20 * noise((1, width), 90, 4)[0] + 9 * noise((1, width), 9, 5)[0]
    y = np.arange(height)[:, None]
    depth = y - line
    speck = 0.6 * noise(s, 1.6, 6) + 0.4 * noise(s, 5, 8)
    white = (depth < 0) | (speck < 0.5 * np.exp(-np.maximum(depth, 0) / 9))
    save_ink(OUT / "edge.webp", white, (255, 255, 255), 0.6)


BUTTON = [(7, 19), (24, 9), (47, 6), (72, 7), (91, 13), (98, 37), (96, 66), (89, 87),
          (70, 92), (45, 94), (21, 91), (6, 83), (2, 58), (3, 35)]


def button(width=440, height=200):
    """The RSVP button, drawn four times, and the drops a press throws out."""
    sheet = Image.new("L", (width, height))
    points = [(x * width / 100, y * height / 100) for x, y in BUTTON]
    ImageDraw.Draw(sheet).polygon(curve(points), fill=255)
    mask = np.asarray(sheet, float) / 255
    # Print the middle solid so the word on top stays easy to read.
    rim = 1 - np.asarray(sheet.filter(ImageFilter.GaussianBlur(9)), float) / 255
    strip = np.zeros((height, width * FRAMES))
    for f in range(FRAMES):
        speck = 0.7 * noise(mask.shape, 1.8, 70) + 0.3 * noise(mask.shape, 1.8, 71 + f)
        bare = speck < rim * 0.7 * noise(mask.shape, 26, 80)
        strip[:, f * width : (f + 1) * width] = warp(mask, 500 + f * 100, 5) * ~bare
    save_ink(Path("src/rsvp-ink.webp"), strip, (0, 0, 0), 0.8)

    rng = np.random.default_rng(12)
    drops = Image.new("L", (width * 3 // 2, height * 2))
    draw = ImageDraw.Draw(drops)
    for angle in np.linspace(0, 2 * np.pi, 13, endpoint=False):
        angle += rng.normal(0, 0.2)
        far = 0.76 + 0.12 * rng.random()
        r = rng.choice([3, 4, 6], p=[0.4, 0.35, 0.25])
        x = drops.width / 2 * (1 + far * np.cos(angle))
        y = drops.height / 2 * (1 + far * np.sin(angle) * 0.72)
        draw.ellipse((x - r * 1.3, y - r, x + r * 1.3, y + r), fill=255)
    save_ink(OUT / "drops.webp", warp(np.asarray(drops, float) / 255, 90, 7), (0, 0, 0), 0.8)


def save_ink(path, mask, color, soften):
    alpha = Image.fromarray((mask * 255).astype("uint8")).filter(
        ImageFilter.GaussianBlur(soften)
    )
    art = Image.new("RGBA", alpha.size, color + (0,))
    art.putalpha(alpha)
    art.save(path, "WEBP", quality=70, alpha_quality=60, method=6)


# Name, source and crop, as shares of the photo: left, top, right, bottom.
MIXER = "mu0akf9q-nyc-healthcare-builders-rooftop-mixer"
TQ = "7z6dr7uw-tq-ventures-dinner"
CUP = "nrletiv9-builders-cup-2026-a-hackathon-by-ramp"
PRINTS = [
    ("pitch", f"{CUP}/IMG_8200.webp", (0, 0.08, 1, 0.9)),
    ("stripe", "pm7ju8nh-stripe-dinner/01.webp", (0, 0.06, 1, 0.96)),
    ("team", f"{CUP}/IMG_8197.webp", (0, 0.17, 0.9, 0.99)),
    ("sidewalk", "ir6ssuak-soxton-ai-dinner/IMG_6778.webp", (0.12, 0.11, 0.91, 0.93)),
    ("friends", "dsysfoju-chelsea-commons-dinner-hosted-by-chelsea-commons-x-menlo-ventures-x-rho/IMG_0088.webp", (0.08, 0.1, 0.91, 0.96)),
    ("sundaes", f"{MIXER}/IMG_8178.webp", (0, 0.05, 1, 1)),
]


ROLL = [
    (f"{TQ}/B41C345C-79E7-4684-82E9-4ACA06AB73FD_1_201_a.webp", (0.03, 0.55, 0.51, 0.99)),
    (f"{MIXER}/IMG_8176.webp", (0.08, 0.135, 0.948, 0.79)),
    (f"{MIXER}/IMG_8179.webp", (0.14, 0.39, 0.78, 0.94)),
    (f"{TQ}/13CC9011-23CC-46C0-8319-DAD1F23C4BD9_1_201_a.webp", (0, 0.42, 1, 1)),
    (f"{TQ}/33220059-9881-4EA8-B53C-0ED5FAB7F9AB_1_201_a.webp", (0, 0.34, 1, 0.97)),
    ("31s59mlz-pizza-poker-board-games-with-pareto/IMG_7949.webp", (0.09, 0.13, 0.97, 0.8)),
    (f"{TQ}/EF1E4F10-9AA4-4F28-B882-6EB9E6DE9948_1_201_a.webp", (0, 0.1, 0.85, 0.95)),
    ("zxcggiex-slow-ventures-soxton/01.webp", (0.16, 0.06, 0.69, 0.76)),
    ("jxxvlz64-firstmark-rho-pasta-making/01.webp", (0.29, 0.37, 0.9, 1)),
    (f"{TQ}/76688FE3-BA8D-485E-A258-5924C1B9A161_1_201_a.webp", (0, 0.27, 1, 1)),
    (f"{CUP}/IMG_8202.webp", (0.06, 0.6, 0.82, 0.995)),
    ("9fiw8f43-boat-party/01.webp", (0, 0.12, 1, 0.96)),
]


def prints():
    roll = Path("public/roll")
    roll.mkdir(exist_ok=True)
    assert {source for _, source, _ in PRINTS}.isdisjoint(source for source, _ in ROLL)
    for folder, entries, size, quality in [
        (OUT, PRINTS, (1600, 840), 85),
        (roll, [(str(i), *shot) for i, shot in enumerate(ROLL, 1)], (670, 540), 87),
    ]:
        for name, source, crop in entries:
            photo = Image.open(EVENTS / source).convert("RGB")
            photo = photo.crop([round(f * v) for f, v in zip(crop, photo.size * 2)])
            photo.thumbnail(size, Image.Resampling.LANCZOS)
            # A small lift offsets compression without changing the colour balance.
            rgb = np.asarray(photo, dtype="float32")
            lifted = rgb + 0.08 * rgb * (1 - rgb / 255)
            target = folder / f"{name}.webp"
            Image.fromarray(lifted.round().astype("uint8")).save(target, quality=quality)
            with Image.open(target) as export:
                assert not export.getexif() and not export.info.get("xmp")
                # Check small areas so brighter skies cannot hide darker faces.
                grid = (photo.width // 16, photo.height // 16)
                before = photo.convert("L").resize(grid, Image.Resampling.BOX)
                after = export.convert("L").resize(grid, Image.Resampling.BOX)
                assert np.all(np.asarray(after) >= np.asarray(before)), target


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    paper()
    edge()
    button()
    prints()
    ink("arch", ARCH, np.array([0, 0, 0]), (255, 255, 255), 11)
    ink("drift", DRIFT, np.array([255, 255, 255]), (0, 0, 0), 23)
