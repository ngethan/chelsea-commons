#!/usr/bin/env python3
"""Draw the ink stamp that RSVP leaves on the page.

    python3 -m pip install pillow numpy scipy fonttools brotli
    python3 scripts/stamp.py

Writes public/print/stamp.webp: the words in blue ink with a worn edge and dry
specks, on nothing. The page multiplies it over whatever is underneath.
"""
from io import BytesIO
from pathlib import Path

import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, map_coordinates

WORDS = "You’re\nnext"
BLUE = (6, 82, 222)
W, H = 1400, 960
SCALE = 2  # drawn large, then reduced
rng = np.random.default_rng(12)


def noise(size, shape):
    """Smooth noise around 0 with features about `size` pixels wide."""
    n = gaussian_filter(rng.normal(size=shape), size)
    return n / n.std()


font = TTFont("public/fonts/NeueMontreal-Medium.woff2")
font.flavor = None
file = BytesIO()
font.save(file)
file.seek(0)

w, h = W * SCALE, H * SCALE
sheet = Image.new("L", (w, h))
pen = ImageDraw.Draw(sheet)
face = ImageFont.truetype(file, 518 * SCALE)
y = 425 * SCALE
for line in WORDS.split("\n"):
    # Set tight like the headline, one letter at a time.
    advance = [face.getlength(c) - 0.045 * face.size for c in line]
    x = (w - sum(advance)) / 2
    for letter, step in zip(line, advance):
        pen.text((x, y), letter, fill=255, font=face, anchor="ls")
        x += step
    y += 0.84 * face.size
form = np.asarray(sheet, float) / 255
shape = form.shape

# Rubber never meets the page quite squarely, so the edge wanders.
yy, xx = np.mgrid[:h, :w].astype(float)
wander = [3 * noise(34, shape) + 1.3 * noise(5, shape) for _ in range(2)]
form = map_coordinates(form, [yy + wander[0], xx + wander[1]], order=1)
form = gaussian_filter(form, 1.6)

# Dry specks, thicker where the press was light: here the lower left.
light = 0.5 + 0.5 * np.clip((yy / h - xx / w) * 0.9 + 0.35 * noise(120, shape), -1, 1)
grain = 0.75 * noise(2.6, shape) + 0.55 * noise(7, shape)
form *= np.clip((2.35 - 1.15 * light - grain) * 5, 0, 1)

ink = np.zeros((h, w, 4), "uint8")
ink[..., :3] = BLUE
ink[..., 3] = (np.clip(form * 1.6 - 0.3, 0, 1) * 255).astype("uint8")
Image.fromarray(ink).resize((W, H), Image.LANCZOS).save(
    Path("public/print/stamp.webp"), "WEBP", quality=50, alpha_quality=40, method=6
)
