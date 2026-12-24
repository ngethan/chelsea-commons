"""Cuts the painted skyline and the photos the home page's towers are built from.

    python scripts/painted-city.py <painting>
    python scripts/painted-city.py photos

Needs pillow, numpy and scipy. The painting is Manhattan on white paper. This
writes, into public/home:

  <name>-<w>.webp       the city with the paper around it cut away
  <name>-front.webp     the near rooftops alone, which the photo towers rise behind
  <name>-strokes.webp   when each spot gets painted (red) and lit (green)

"wide" is the whole painting, "tall" the part around its tallest tower.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/home"
rng = np.random.default_rng(7)

# Left and right, as shares of the painting, and the widths to save.
VIEWS = {"wide": ((0, 1), (1600, 2752)), "tall": ((0.095, 0.426), (900,))}

# The line where the near rooftops meet the city behind, left to right, on a sheet 3200 wide.
ROOFS = [
    (0, 608), (50, 612), (50, 555), (150, 565), (150, 635), (270, 655), (282, 685), (270, 745), (265, 1040),
    (320, 1040), (318, 985), (330, 975), (365, 970), (365, 940), (480, 945), (482, 975), (540, 975), (545, 985),
    (595, 980), (597, 958), (640, 958), (645, 985), (680, 975), (683, 940), (695, 928), (730, 932), (733, 982),
    (750, 980), (755, 958), (788, 960), (795, 985), (880, 975), (886, 990), (890, 1080), (920, 1070), (935, 1080),
    (935, 1105), (960, 1092), (1020, 1090), (1022, 1110), (1055, 1108), (1050, 1078), (1110, 1075), (1115, 1040),
    (1135, 1025), (1180, 1030), (1205, 1028), (1210, 1055), (1255, 1055), (1260, 1020), (1290, 1020), (1310, 1032),
    (1395, 1050), (1400, 1040), (1430, 1040), (1432, 1055), (1505, 1050), (1510, 1075), (1555, 1070), (1560, 1110),
    (1580, 1135), (1600, 1130), (1610, 1080), (1640, 1085), (1645, 1110), (1700, 1120), (1702, 1060), (1770, 1025),
    (1820, 1035), (1825, 1055), (1905, 1055), (1900, 1130), (1960, 1190), (2000, 1220), (2030, 1200), (2030, 1110),
    (2050, 1095), (2060, 1055), (2100, 1058), (2215, 1068), (2245, 1078), (2250, 1105), (2290, 1100), (2330, 1075),
    (2365, 1060), (2385, 1060), (2400, 1075), (2405, 1100), (2430, 1085), (2590, 1090), (2615, 1085), (2650, 1095),
    (2655, 1060), (2685, 1060), (2685, 975), (2670, 925), (2640, 920), (2640, 910), (2765, 880), (2795, 875),
    (2793, 750), (2945, 752), (2948, 830), (2965, 825), (2970, 812), (3028, 812), (3035, 875), (3200, 872),
]


def near(size):
    """The near rooftops, from ROOFS down to the foot of the painting."""
    k = size[0] / 3200
    sheet = Image.new("L", size)
    line = [(x * k, y * k) for x, y in ROOFS]
    ImageDraw.Draw(sheet).polygon([(0, size[1]), *line, (size[0], size[1])], fill=255)
    return sheet.filter(ImageFilter.GaussianBlur(1.5))


def cut(a):
    """Take the paper away from around the city, not from inside it."""
    pale = a.min(axis=2) > 240
    labels, _ = nd.label(pale)
    rim = np.unique(np.concatenate([labels[0], labels[-1]]))
    out = np.isin(labels, rim[rim > 0])
    alpha = nd.gaussian_filter((~nd.binary_dilation(out, iterations=2)).astype(float), 1.4)
    near = nd.distance_transform_edt(nd.binary_dilation(out, iterations=5), return_distances=False, return_indices=True)
    return np.dstack([a[near[0], near[1]], (alpha * 255).astype(np.uint8)])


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
    pulls = 15 if w > h else 7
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


def city(path):
    a = np.array(Image.open(path).convert("RGB"))
    art = Image.fromarray(cut(a), "RGBA")
    front = Image.new("LA", art.size)
    front.putalpha(near(art.size))
    for name, ((left, right), widths) in VIEWS.items():
        box = (round(left * art.width), 0, round(right * art.width), art.height)
        part = art.crop(box)
        front.crop(box).resize((widths[0], round(widths[0] * part.height / part.width)), Image.LANCZOS).save(
            OUT / f"{name}-front.webp", quality=50, alpha_quality=90, method=6)
        for w in widths:
            file = OUT / f"{name}-{w}.webp"
            part.resize((w, round(w * part.height / part.width)), Image.LANCZOS).save(file, quality=80, method=6)
            print(file.name, file.stat().st_size // 1024, "KB")
        w = 1000 if name == "wide" else 460
        when = strokes(w, round(w * part.height / part.width))
        Image.fromarray((when.clip(0, 1) * 250).astype(np.uint8)).save(OUT / f"{name}-strokes.webp", quality=82, method=6)


# Each crop: its photo in public/orbit, its shape, and the part it shows.
SHAPES = {"broad": (1000, 354), "studio": (480, 416), "narrow": (270, 450)}
CROPS = {
    "boat": ("10", "broad", (0, 100, 900, 419)), "terrace": ("33", "broad", (40, 88, 800, 357)),
    "harbor": ("34", "broad", (30, 110, 880, 411)), "cup": ("32", "broad", (120, 215, 800, 456)),
    "poker": ("1", "studio", (165, 0, 540, 325)), "candles": ("2", "studio", (0, 340, 440, 721)),
    "lantern": ("5", "studio", (190, 240, 703, 685)), "gesture": ("7", "studio", (240, 225, 708, 631)),
    "round": ("9", "studio", (400, 100, 800, 447)),
    "sidewalk": ("13", "studio", (225, 180, 655, 553)), "pasta": ("14", "studio", (420, 0, 900, 416)),
    "rooftop": ("15", "studio", (60, 110, 700, 665)), "dusk": ("16", "studio", (240, 260, 704, 662)),
    "team": ("19", "studio", (90, 165, 580, 590)), "long": ("26", "studio", (385, 260, 714, 545)),
    "office": ("27", "studio", (520, 145, 870, 448)), "stripe": ("28", "studio", (0, 120, 440, 501)),
    "thumb": ("15", "narrow", (480, 160, 700, 527)), 
    "grin": ("28", "narrow", (690, 190, 900, 540)), "glasses": ("28", "narrow", (20, 150, 230, 500)),
    "jersey": ("19", "narrow", (230, 330, 420, 647)),
    "cap": ("1", "narrow", (395, 20, 540, 262)), "toast": ("29", "narrow", (540, 170, 718, 467)),
    "kitchen": ("14", "narrow", (590, 10, 770, 310)),
}


def photos():
    """Natural color, a little lighter. Only tone changes."""
    for name, (source, shape, box) in CROPS.items():
        a = np.asarray(Image.open(ROOT / f"public/orbit/{source}.webp").convert("RGB").crop(box), float) / 255
        low, high = np.percentile(a, 1), np.percentile(a, 99)
        a = np.clip((a - low * 0.8) / (high - low * 0.8), 0, 1)
        cast = a.reshape(-1, 3).mean(axis=0)
        a = np.clip(a * (cast.mean() / cast) ** 0.25, 0, 1)
        grey = a.mean()
        a = a ** (np.log(0.42) / np.log(np.clip(grey, 0.2, 0.42)))
        a = np.clip(a + (a * a * (3 - 2 * a) - a) * 0.25, 0, 1)
        luma = a @ [0.2126, 0.7152, 0.0722]
        a = np.clip(luma[..., None] + (a - luma[..., None]) * 1.05, 0, 1)
        Image.fromarray((a * 255).astype(np.uint8)).resize(SHAPES[shape], Image.LANCZOS).save(
            OUT / f"{name}.webp", quality=76, method=6)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    photos() if sys.argv[1] == "photos" else city(sys.argv[1])
