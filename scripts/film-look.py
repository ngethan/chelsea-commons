#!/usr/bin/env python3
"""Give a digital event photo a light instant-film look, to sit with the scans.

    python3 -m pip install pillow numpy
    python3 scripts/film-look.py original.jpg public/assets/events/<folder>/01.webp

Only for phone and camera photos. The rooftop mixer, TQ Ventures and Builders Cup
photos are scans of real instant film, so they are used as they are: a second
film look, or added contrast, burns out their whites and skin.

Only color, tone, softness and grain change, and no midtone gets darker. Always
start from the original, because running it twice fades a photo twice. The export
carries no metadata.
"""
import io
import sys

import numpy as np
from PIL import Image, ImageCms, ImageFilter, ImageOps

SHORT_SIDE = 1000
# What pure black becomes. The scans sit near 30; two thirds of that still reads as rich.
BLACK = np.array([21, 18, 17]) / 255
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
    # Lean the room's light toward the film's warmth, keeping each pixel's brightness.
    linear = a**2.2
    mean = np.log(linear.mean((0, 1)) + 1e-4)
    warm = linear * np.exp(0.35 * (CAST - (mean - mean[1])))
    linear = warm * (linear @ LUMA + 1e-6)[..., None] / (warm @ LUMA + 1e-6)[..., None]
    # Roll bright channels off instead of clipping them to a flat color.
    over = np.maximum(linear - 0.8, 0)
    a = (np.minimum(linear, 0.8) + 0.2 * (1 - np.exp(-over / 0.2))) ** (1 / 2.2)

    a = blur(a, 0.8)
    glow = blur(np.maximum(a - 0.7, 0) / 0.3, 22)
    a = 1 - (1 - a) * (1 - 0.07 * glow)

    # Mute strong color a little and leave skin alone.
    luma = (a @ LUMA)[..., None]
    chroma = a - luma
    strength = np.abs(chroma).max(-1, keepdims=True)
    a = luma + chroma * 1.08 / (1 + 0.7 * strength)
    a = a + BLACK * np.clip(1 - a, 0, 1) ** 4

    noise = np.random.default_rng(7).normal(0.5, 0.15, a.shape[:2])
    grain = blur(noise, 0.8) - 0.5
    return a + (grain / grain.std() * 0.007)[..., None]


if __name__ == "__main__":
    source, target = sys.argv[1:]
    graded = (np.clip(film(load(source)), 0, 1) * 255).round().astype("uint8")
    Image.fromarray(graded).save(target, "WEBP", quality=82, method=6)
