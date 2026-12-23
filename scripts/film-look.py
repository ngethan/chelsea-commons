#!/usr/bin/env python3
"""Give an event photo the soft instant-film look of the July rooftop photos.

    python3 -m pip install pillow numpy
    python3 scripts/film-look.py original.jpg public/assets/events/<folder>/01.webp

Only color, tone, softness and grain change. Always start from the original,
because running it twice fades a photo twice. The export carries no metadata.
"""
import io
import sys

import numpy as np
from PIL import Image, ImageCms, ImageFilter, ImageOps

SHORT_SIDE = 1000
# Darkest and lightest tones, measured on the film scans.
BLACK = np.array([33, 28, 27]) / 255
WHITE = np.array([232, 231, 228]) / 255
# Average warmth of the film scans, as log(R/G) and log(B/G) in linear light.
CAST = np.array([0.42, 0.0, -0.38])
LUMA = np.array([0.2126, 0.7152, 0.0722])


def load(path):
    image = ImageOps.exif_transpose(Image.open(path))
    icc = image.info.get("icc_profile")
    image = image.convert("RGB")
    if icc:
        source = ImageCms.ImageCmsProfile(io.BytesIO(icc))
        image = ImageCms.profileToProfile(
            image, source, ImageCms.createProfile("sRGB")
        )
    scale = SHORT_SIDE / min(image.size)
    if scale < 1:
        size = [round(side * scale) for side in image.size]
        image = image.resize(size, Image.Resampling.LANCZOS)
    return np.asarray(image, float) / 255


def blur(a, radius):
    image = Image.fromarray((np.clip(a, 0, 1) * 255).round().astype("uint8"))
    return np.asarray(image.filter(ImageFilter.GaussianBlur(radius)), float) / 255


def film(a):
    # Pull the room's light part of the way to the film's own warmth.
    linear = a**2.2
    mean = np.log(linear.mean((0, 1)) + 1e-4)
    gain = np.exp(0.6 * (CAST - (mean - mean[1])))
    linear = linear * gain / (gain @ LUMA)
    # Roll bright channels off instead of clipping them to a flat color.
    over = np.maximum(linear - 0.8, 0)
    a = (np.minimum(linear, 0.8) + 0.2 * (1 - np.exp(-over / 0.2))) ** (1 / 2.2)

    a = blur(a, 1.8)
    glow = blur(np.maximum(a - 0.7, 0) / 0.3, 22)
    a = 1 - (1 - a) * (1 - 0.14 * glow)

    # Mute color, and strong color more than skin.
    luma = (a @ LUMA)[..., None]
    chroma = a - luma
    strength = np.abs(chroma).max(-1, keepdims=True)
    a = luma + chroma * 1.15 / (1 + 1.3 * strength)

    low, high = np.percentile(a @ LUMA, [0.5, 99.5])
    a = np.clip((a - low) / (high - low), 0, 1)
    a = 0.8 * a + 0.2 * a * a * (3 - 2 * a)
    a = BLACK + (WHITE - BLACK) * a

    noise = np.random.default_rng(7).normal(0.5, 0.15, a.shape[:2])
    grain = blur(noise, 0.8) - 0.5
    return a + (grain / grain.std() * 0.011)[..., None]


if __name__ == "__main__":
    source, target = sys.argv[1:]
    graded = (np.clip(film(load(source)), 0, 1) * 255).round().astype("uint8")
    Image.fromarray(graded).save(target, "WEBP", quality=82, method=6)
