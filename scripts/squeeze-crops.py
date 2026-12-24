#!/usr/bin/env python3
"""Cut the home row's photos and plan what each one shows at every width.

    python3 -m pip install pillow numpy
    python3 scripts/squeeze-crops.py          # everything
    python3 scripts/squeeze-crops.py --plan   # only plan again, from the last cuts

A photo in the row can be any width from a sliver to wide open. For each width
this picks the part to show: a plain patch of color when it is thin, then whole
faces, never half of one, moving as little as it can in between. Faces are found
on this Mac (scripts/squeeze-faces.swift). Writes public/row/ and
src/data/row-photos.json. The exports carry no metadata.
"""
import json
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

EVENTS = Path("public/assets/events")
OUT = Path("public/row")
HEIGHTS = {"": 900, "-s": 640}
# Widths to plan for, as a share of the row's height.
MOST = 1.3
THINNEST = 0.12
WIDTHS = MOST * np.linspace(THINNEST, 1, 33) ** 2
FINDER = ".context/tmp/squeeze-faces/find"

# name, file, description, the part to keep (left, top, right, bottom),
# heads the detector can't see (left, right), where the sliver looks if not chosen here.
PHOTOS = [
    ("table", "7z6dr7uw*/33220059*", "Mid-story at dinner", (0, 0.27, 1, 1), [(0, 0.2), (0.9, 1)], None),
    ("poker", "31s59mlz*/*", "Poker night", (0, 0.2, 1, 0.92), [(0.22, 0.5)], None),
    ("flash", "7z6dr7uw*/B41C345C*", "Talking across the table at dinner", (0, 0.2, 1, 0.96), [(0, 0.2), (0.38, 0.5), (0.68, 0.85)], None),
    ("friends", "7z6dr7uw*/76688FE3*", "Friends at dinner", (0, 0.42, 1, 1), [], None),
    ("long", "7z6dr7uw*/13CC9011*", "Dinner by candlelight", (0, 0.45, 1, 1), [], None),
    ("six", "7z6dr7uw*/4D61EA98*", "Six friends at dinner", (0, 0.36, 1, 1), [], None),
    ("round", "8i0goieb*/*", "A round table at dinner", (0, 0.12, 1, 0.85), [], None),
    ("boat", "9fiw8f43*/*", "Boat party", (0, 0.04, 1, 1), [], None),
    ("wine", "dsysfoju*/IMG_0082*", "Dinner by the wine shelves", (0, 0.22, 1, 1), [], None),
    ("shelves", "dsysfoju*/IMG_0088*", "Three friends by the wine shelves", (0, 0.16, 1, 1), [], None),
    ("sidewalk", "ir6ssuak*/*", "Sidewalk dinner", (0, 0.22, 1, 1), [], None),
    ("pasta", "jxxvlz64*/*", "Making pasta", (0, 0, 1, 1), [(0.82, 0.93)], None),
    ("rooftop", "mu0akf9q*/IMG_8176*", "Laughing at the rooftop mixer", (0, 0.18, 1, 0.9), [(0, 0.05)], None),
    ("sunset", "mu0akf9q*/IMG_8177*", "Rooftop mixer at sunset", (0, 0.34, 1, 0.96), [(0.26, 0.36)], None),
    ("jerseys", "nrletiv9*/IMG_8196*", "Builders Cup team", (0, 0.26, 1, 1), [], None),
    ("laptops", "nrletiv9*/IMG_8197*", "Building at the Builders Cup", (0, 0.1, 1, 0.92), [(0.48, 0.6)], None),
    ("desk", "nrletiv9*/IMG_8198*", "Hosts at the Builders Cup", (0, 0.18, 1, 0.92), [], None),
    ("stripes", "nrletiv9*/IMG_8199*", "Two friends at the Builders Cup", (0, 0.25, 1, 0.88), [], None),
    ("ramp", "nrletiv9*/IMG_8201*", "Two builders at the Builders Cup", (0, 0.24, 1, 0.88), [], None),
    ("m13", "p1tqv9u2*/*", "Dinner with M13", (0, 0.32, 1, 1), [(0, 0.08)], None),
    ("harvey", "pg0du82x*/*", "Pizza and board games at Harvey", (0, 0.2, 1, 0.95), [(0.3, 0.36)], None),
    ("stripe", "pm7ju8nh*/*", "Stripe dinner", (0, 0, 1, 1), [], None),
    ("lerer", "tdxwxj1w*/*", "Dinner with Lerer Hippeau", (0, 0.2, 1, 0.95), [], None),
    ("skyline", "../../orbit/33.webp", "Rooftop social", (0, 0.02, 1, 1), [], None),
    ("liberty", "../../orbit/34.webp", "By the Statue of Liberty", (0, 0, 1, 1), [], 0.492),
]


def plan(image, heads, look):
    """The middle of what to show, at each width, in row heights."""
    height = image.height
    aspect = image.width / height
    lab = np.asarray(image.convert("LAB").resize((round(aspect * 200), 200)), float)
    chroma = np.hypot(lab[..., 1] - 128, lab[..., 2] - 128).mean(0) / 40
    light = lab[..., 0].mean(0) / 255
    middles = np.linspace(0, aspect, 161)
    best, back = None, []
    for k, w in enumerate(WIDTHS):
        w = min(w, aspect)
        left, right = middles - w / 2, middles + w / 2
        cost = np.zeros_like(middles)
        for a, b, size in heads:
            seen = np.clip(np.minimum(right, b) - np.maximum(left, a), 0, None)
            share = seen / (b - a)
            cut = share < 0.97
            cost += cut * (14 * size * share * (1 - share) + 1.6 * seen / w)
            cost -= ~cut * 2.2 * size
        if w < 0.12:
            for n, middle in enumerate(middles):
                part = slice(int(max(0, left[n]) * 200), max(1, int(right[n] * 200)))
                cost[n] -= 0.9 * (np.nan_to_num(chroma[part].mean()) + 0.7 * np.nan_to_num(light[part].mean()))
            if look is not None:
                cost += 4000 * (middles / aspect - look) ** 2
        cost += 1e6 * ((left < -1e-6) | (right > aspect + 1e-6))
        if best is None:
            best = cost
        else:
            grown = w - min(WIDTHS[k - 1], aspect)
            slide = np.abs(middles[:, None] - middles[None]) / max(grown, 0.03)
            total = best[None] + (0.05 * slide + 0.3 * np.clip(slide - 2.5, 0, None) ** 2) * grown / 0.05
            back.append(total.argmin(1))
            best = cost + total.min(1)
    n = int(best.argmin())
    path = [n]
    for step in reversed(back):
        path.append(n := int(step[n]))
    return smooth(middles[path[::-1]], aspect)


def smooth(path, aspect):
    """Even steps along the square root of the width, eased so a photo never jerks as it opens."""
    even = path
    bell = np.exp(-(np.arange(-3, 4) ** 2) / 1.2)
    even = np.convolve(np.pad(even, 3, "edge"), bell / bell.sum(), "valid")
    half = np.minimum(WIDTHS, aspect) / 2
    return np.clip(even, half, aspect - half).round(3).tolist()


def cut(photo):
    name, pattern, label, box, extra, look = photo
    source = next(EVENTS.glob(pattern)) if "*" in pattern else EVENTS / pattern
    image = Image.open(source).convert("RGB")
    w, h = image.size
    image = image.crop([round(v) for v in (box[0] * w, box[1] * h, box[2] * w, box[3] * h)])
    h = image.height
    aspect = image.width / h
    faces = Path(f"{FINDER}-{name}.json")
    if "--plan" not in sys.argv:
        for suffix, most in HEIGHTS.items():
            size = min(most, h)
            image.resize((round(size * aspect), size), Image.Resampling.LANCZOS).save(
                OUT / f"{name}{suffix}.webp", quality=76, method=4
            )
        faces.write_bytes(subprocess.check_output([FINDER, str(OUT / f"{name}.webp")]))
    found = json.loads(faces.read_text())
    scale = min(HEIGHTS[""], h)
    # A head is wider than its face.
    heads = [
        ((x - 0.14 * fw) / scale, (x + 1.14 * fw) / scale, fh / scale)
        for x, _, fw, fh in next(iter(found.values()))
    ]
    heads += [(a * aspect, b * aspect, 0.12) for a, b in extra]
    return {"name": name, "label": label, "ratio": round(aspect, 3), "middles": plan(image, heads, look)}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    Path(FINDER).parent.mkdir(parents=True, exist_ok=True)
    subprocess.check_call(["swiftc", "-O", "scripts/squeeze-faces.swift", "-o", FINDER])
    with ProcessPoolExecutor(6) as pool:
        photos = list(pool.map(cut, PHOTOS))
    Path("src/data").mkdir(exist_ok=True)
    Path("src/data/row-photos.json").write_text(json.dumps({"most": MOST, "thinnest": THINNEST, "photos": photos}, indent="\t") + "\n")


if __name__ == "__main__":
    main()
