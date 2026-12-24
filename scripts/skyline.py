#!/usr/bin/env python3
"""Crop the photos that stand as buildings in the home page's skyline.

    python3 -m pip install pillow
    python3 scripts/skyline.py

Reads src/components/skyline.json, where sizes are in city units: one unit is
one pixel on a 1440 by 900 screen. Writes public/skyline. Photos are cropped and
made smaller, never larger, and the exports carry no metadata.
"""
import json
from pathlib import Path

from PIL import Image, ImageOps

ASSETS = Path("public/assets")
OUT = Path("public/skyline")
# Pixels per unit: sharp on a 1920 wide screen at double density.
SHARP = 2.4
# Below this a photo looks soft on an ordinary laptop, so choose another crop.
SOFT = 1.7


def find(source):
    return next(p for p in sorted(ASSETS.glob(f"{source}*")) if p.is_file())


def main():
    city = json.loads(Path("src/components/skyline.json").read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    total = 0
    for name, photo in city["photos"].items():
        image = ImageOps.exif_transpose(Image.open(find(photo["src"]))).convert("RGB")
        w, h = photo["w"], photo["h"] + city["bleed"]
        # Source pixels per unit: as much of the photo as fits, standing on its bottom edge.
        scale = min(image.width / w, image.height / h)
        width, height = w * scale, h * scale
        left = min(photo["left"] * image.width, image.width - width)
        top = image.height - height
        crop = image.crop([round(v) for v in (left, top, left + width, top + height)])
        size = [round(side * min(1, SHARP / scale)) for side in crop.size]
        path = OUT / f"{name}.webp"
        crop.resize(size, Image.Resampling.LANCZOS).save(path, "WEBP", quality=78, method=6)
        total += path.stat().st_size
        print(f"{name:12} {size[0]}x{size[1]} {scale:.2f} px/unit{'  SOFT' if scale < SOFT else ''}")
    print(f"{total / 1024:.0f} KB")


if __name__ == "__main__":
    main()
