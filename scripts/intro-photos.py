#!/usr/bin/env python3
"""Cut the small photos that open between the words of the home page intro.

    python3 -m pip install pillow numpy
    python3 scripts/intro-photos.py

Writes public/intro. Each crop keeps its natural color: the only change is that
something white in the photo becomes a neutral white. No tone is darkened, and
the exports carry no metadata.
"""
from pathlib import Path

import numpy as np
from PIL import Image

ASSETS = Path("public/assets")
OUT = Path("public/intro")
MIXER = "events/mu0akf9q-nyc-healthcare-builders-rooftop-mixer"
CUP = "events/nrletiv9-builders-cup-2026-a-hackathon-by-ramp"
POKER = "events/31s59mlz-pizza-poker-board-games-with-pareto"
TQ = "events/7z6dr7uw-tq-ventures-dinner"
LUMA = np.array([0.2126, 0.7152, 0.0722])

# Name, source, center and height as shares of the photo, width / height, and a
# patch of something white (left, top, right, bottom), if the photo needs it.
PHOTOS = [
    ("liberty", "letter/yacht-party", (0.495, 0.13), 0.26, 2.7, None),
    ("faces", f"{MIXER}/IMG_8176", (0.42, 0.385), 0.2, 2.7, (0.15, 0.62, 0.35, 0.78)),
    ("room", f"{CUP}/IMG_8197", (0.52, 0.36), 0.22, 2.7, (0.471, 0.395, 0.532, 0.452)),
    ("table", f"{TQ}/B41C345C-79E7-4684-82E9-4ACA06AB73FD_1_201_a", (0.68, 0.62), 0.36, 1.5, (0.8, 0.68, 0.95, 0.8)),
    ("poker", f"{POKER}/IMG_7949", (0.5, 0.45), 0.29, 1.5, (0.22, 0.52, 0.42, 0.75)),
    ("pasta", "events/jxxvlz64-firstmark-rho-pasta-making/01", (0.72, 0.42), 0.6, 1.5, None),
]


def neutral(a, patch):
    """Take the cast out of the light, keeping every pixel at least as bright."""
    linear = a**2.2
    h, w = a.shape[:2]
    left, top, right, bottom = patch
    white = linear[int(top * h) : int(bottom * h), int(left * w) : int(right * w)]
    white = np.median(white.reshape(-1, 3), 0)
    fixed = linear * (white @ LUMA) / white
    fixed *= np.maximum(1, (linear @ LUMA) / (fixed @ LUMA + 1e-6))[..., None]
    return fixed.clip(0, 1) ** (1 / 2.2)


def cut(source, center, tall, ratio, patch):
    photo = Image.open(ASSETS / f"{source}.webp").convert("RGB")
    a = np.asarray(photo, float) / 255
    if patch:
        a = neutral(a, patch)
    h, w = a.shape[:2]
    high = tall * h
    wide = high * ratio
    left = min(max(0, center[0] * w - wide / 2), w - wide)
    top = min(max(0, center[1] * h - high / 2), h - high)
    box = [round(v) for v in (left, top, left + wide, top + high)]
    return Image.fromarray((a * 255).round().astype("uint8")).crop(box)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, source, center, tall, ratio, patch in PHOTOS:
        photo = cut(source, center, tall, ratio, patch)
        photo.save(OUT / f"{name}.webp", "WEBP", quality=82, method=6)
        print(name, photo.size)
