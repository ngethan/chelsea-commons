"""Cuts the city paintings for the public pages.

    python scripts/paintings.py <folder holding city, rise, street, harbor and bay .jpg>

Needs pillow, numpy and scipy. Each painting is on white paper: the sky is bare
and the lower edge breaks off in dry brush. This makes the paper pure white, so
no edge of the picture shows on the page, and writes into public/painted:

  <name>-<w>.webp      the whole view, for wide screens
  <name>-tall.webp     the part a phone shows
  strokes-wide.webp    when each spot gets painted (red) and lit (green)
  strokes-tall.webp
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

OUT = Path(__file__).resolve().parent.parent / "public/painted"
WIDTHS = (1600, 2752, 3840)
rng = np.random.default_rng(7)

# Left, top, right and bottom, as shares of the painting.
VIEWS = {
    "city": ((0, 0, 1, 1), (0.095, 0, 0.426, 1)),
    "rise": ((0.04, 0, 1, 1), (0.56, 0, 0.97, 1)),
    "street": ((0, 0.13, 0.965, 0.985), (0, 0.13, 0.475, 0.985)),
    "harbor": ((0, 0, 1, 1), (0.07, 0, 0.57, 1)),
    "bay": ((0, 0.03, 1, 1), (0.44, 0.16, 0.95, 1)),
}
# Pixels to give back to the paper: a second Chrysler Building, and a stroke the canvas cut off.
ERASE = {"city": (4600, 900, 4757, 1262), "harbor": (1380, 2540, 1640, 2688)}


def paper(name, a):
    """Pure white wherever the paper shows, fading into the thinnest paint."""
    if name in ERASE:
        x0, y0, x1, y1 = ERASE[name]
        a[y0:y1, x0:x1] = 255
    bare = np.clip((a.min(axis=2) - 236) / 12, 0, 1)[..., None]
    a = a + (255 - a) * bare * bare * (3 - 2 * bare)
    rows = np.arange(len(a))[::-1, None, None]
    return 255 - (255 - a) * np.clip(rows / 30, 0, 1)


def lay(time, x, wide, y0, y1, start, length):
    """One pull of a wide flat brush from y0 to y1, keeping the earliest paint."""
    h, w = time.shape
    a, b = int(max(0, x - wide / 2)), int(min(w, x + wide / 2))
    if b <= a:
        return
    n = b - a
    hair = nd.gaussian_filter1d(rng.standard_normal(n), 1.1)
    clump = nd.gaussian_filter1d(rng.standard_normal(n), wide / 9)
    ragged = hair / hair.std() * 0.4 + clump / clump.std() * 0.8
    ys = np.arange(h)[:, None]
    along = (ys - y0) / (y1 - y0)
    t = start + length * (np.clip(along, 0, 1) + 0.05 * ragged)
    end = 1 + 0.03 * ragged
    # The outer hairs run dry, so neighbouring pulls never meet in a straight line.
    dry = np.abs(np.arange(n) - n / 2) < n * (0.4 + 0.1 * rng.random(n))
    time[:, a:b] = np.where((along <= end) & dry, np.minimum(time[:, a:b], t), time[:, a:b])


def strokes(w, h):
    """The city goes up in vertical pulls. Then light crosses it from the left."""
    painted = np.full((h, w), 9.0)
    pulls = 15 if w > 700 else 7
    wide = w / pulls
    for layer in range(2):
        for n in rng.permutation(pulls + 1):
            x = (n + 0.5 * layer) * wide
            start = 0.45 * abs(x / w - 0.24) / 0.76 + 0.14 * layer + rng.uniform(0, 0.12)
            lay(painted, x, wide * 1.5, h, -h * 0.05, start, 0.3)
    lit = np.full((w, h), 9.0)
    rows = 8
    for layer in range(2):
        for n in range(rows + 1):
            y = (n + 0.5 * layer) * h / rows
            lay(lit, y, h / rows * 1.6, 0, w, 0.2 * layer + rng.uniform(0, 0.18), 0.55)
    # Anything the brush missed is finished last.
    return np.dstack([np.minimum(painted, 1), np.minimum(lit.T, 1), np.zeros((h, w))])


def save(art, name, w):
    file = OUT / f"{name}.webp"
    h = round(w * art.height / art.width)
    art.resize((w, h), Image.LANCZOS).save(file, quality=82, method=6)
    print(f"{file.name}  {w} x {h}  {file.stat().st_size // 1024} KB")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, views in VIEWS.items():
        a = np.array(Image.open(Path(sys.argv[1]) / f"{name}.jpg").convert("RGB"), dtype=np.float32)
        art = Image.fromarray(paper(name, a).round().astype(np.uint8))
        wide, tall = (
            art.crop((round(l * art.width), round(t * art.height), round(r * art.width), round(b * art.height)))
            for l, t, r, b in views
        )
        for w in WIDTHS:
            save(wide, f"{name}-{w}", w)
        save(tall, f"{name}-tall", 1200)
    for view, size in (("wide", (1000, 424)), ("tall", (460, 460))):
        when = Image.fromarray((strokes(*size) * 250).astype(np.uint8))
        when.save(OUT / f"strokes-{view}.webp", quality=82, method=6)
