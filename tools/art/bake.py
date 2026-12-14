"""
Bake local image renders into Tanker Line's pixel art: terrain level maps + every sprite, all snapped to
the shared palette in src/render/pixelPalette.ts.

    python tools/art/bake.py --src <folder with the raw renders>

The renders themselves (1024 px Klein output) are not committed; tools/art/sources.json names the
files and seeds used. Needs Pillow + numpy.
"""
import argparse, base64, json, re
from pathlib import Path

import numpy as np
from numpy.fft import fft2, ifft2
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "public" / "assets"
TILE = 128


def load_ramps():
    src = (ROOT / "src/render/pixelPalette.ts").read_text()
    body = src[src.index("export const RAMPS"):src.index("} as const")]
    ramps = {}
    for m in re.finditer(r"(\w+): (\[\[.*?\]\]),", body):
        ramps[m.group(1)] = np.array(json.loads(m.group(2)), dtype=np.uint8)
    return ramps


RAMPS = load_ramps()
OUTLINE = RAMPS["ui"][0]


# ---------- terrain ----------

def blur_wrap(a, s):
    h, w = a.shape
    y = np.fft.fftfreq(h)[:, None]
    x = np.fft.fftfreq(w)[None, :]
    return np.real(ifft2(fft2(a) * np.exp(-2 * (np.pi * s) ** 2 * (x * x + y * y))))


def periodic(u):
    """Moisan periodic + smooth decomposition: drop the smooth part, keep a seamless texture."""
    h, w = u.shape
    v = np.zeros_like(u)
    v[0, :] += u[-1, :] - u[0, :]
    v[-1, :] += u[0, :] - u[-1, :]
    v[:, 0] += u[:, -1] - u[:, 0]
    v[:, -1] += u[:, 0] - u[:, -1]
    q = np.arange(h)[:, None]
    r = np.arange(w)[None, :]
    den = 2 * np.cos(2 * np.pi * q / h) + 2 * np.cos(2 * np.pi * r / w) - 4
    den[0, 0] = 1
    s = fft2(v) / den
    s[0, 0] = 0
    return u - np.real(ifft2(s))


def tile_levels(path, quantiles):
    a = np.asarray(Image.open(path).convert("L").resize((TILE, TILE), Image.BOX), dtype=float)
    a = periodic(a)
    hp = a - blur_wrap(a, 8)  # flatten low-frequency light so hillshade owns the big shapes
    return np.digitize(hp, np.quantile(hp, quantiles)).astype(np.uint8)


def pack_levels(lv):
    flat = lv.reshape(-1)
    return base64.b64encode(bytes((flat[0::2] << 4) | flat[1::2])).decode()


# ---------- sprites ----------

def palette_of(*names):
    return np.concatenate([RAMPS[n] for n in names]).astype(int)


def snap(rgb, pal):
    d = ((rgb[..., None, :].astype(int) - pal[None, None]) ** 2).sum(-1)
    return pal[d.argmin(-1)].astype(np.uint8)


def crop_alpha(im):
    box = im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    return im.crop(box)


def resize_rgba(im, w):
    h = max(1, round(im.height * w / im.width))
    a = np.asarray(im, dtype=float) / 255
    a[..., :3] *= a[..., 3:4]  # premultiply so edges don't pick up the white backdrop
    small = np.stack([np.asarray(Image.fromarray((a[..., c] * 255).astype(np.uint8)).resize((w, h), Image.BOX), dtype=float) / 255 for c in range(4)], -1)
    rgb = np.where(small[..., 3:4] > 0, small[..., :3] / np.maximum(small[..., 3:4], 1e-6), 0)
    return np.clip(rgb * 255, 0, 255), small[..., 3]


def solid_sprite(path, width, pal, outline=True, alpha_cut=0.5):
    rgb, a = resize_rgba(crop_alpha(Image.open(path).convert("RGBA")), width)
    mask = a > alpha_cut
    out = np.zeros(mask.shape + (4,), np.uint8)
    out[..., :3] = snap(rgb, pal)
    out[..., 3] = mask * 255
    if outline:  # inner 1 px outline on every silhouette edge
        p = np.pad(mask, 1)
        edge = mask & ~(p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:])
        out[edge, :3] = OUTLINE
    return Image.fromarray(out)


BAYER4 = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16


def glow_sprite(path, width, pal, alpha_levels=(0.0, 0.3, 0.6, 0.9), dither=False):
    """Effect on black: alpha from brightness, color to the palette. Alpha is either snapped to a few
    steps or, with dither, turned into opaque pixels by ordered dither (spray stays bright over any ground)."""
    im = Image.open(path).convert("RGB")
    a0 = np.asarray(im, dtype=float).max(-1)
    alpha = np.clip((a0 - 18) / 170, 0, 1)
    rgba = np.dstack([np.asarray(im), (alpha * 255).astype(np.uint8)])
    rgb, a = resize_rgba(crop_alpha(Image.fromarray(rgba, "RGBA")), width)
    steps = np.array(alpha_levels)
    qa = steps[np.digitize(a, (steps[1:] + steps[:-1]) / 2)]
    if dither:
        h, w = a.shape
        qa = (a * 1.4 > np.tile(BAYER4, (h // 4 + 1, w // 4 + 1))[:h, :w] + 0.04).astype(float)
    out = np.zeros(a.shape + (4,), np.uint8)
    out[..., :3] = snap(rgb, pal)
    out[..., 3] = (qa * 255).astype(np.uint8)
    out[qa == 0] = 0
    return Image.fromarray(out)


def from_ascii(rows, colors):
    h, w = len(rows), max(map(len, rows))
    out = np.zeros((h, w, 4), np.uint8)
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in colors:
                out[y, x] = colors[ch]
    return Image.fromarray(out)


def handmade():
    f = RAMPS["fire"]
    c = lambda rgb, a=255: (*rgb, a)
    k = {"o": c(OUTLINE), "w": c(RAMPS["ui"][2]), "l": c(RAMPS["smoke"][3])}
    arrow = from_ascii([
        "....oo....", "...owwo...", "..owwwwo..", ".owwwwwwo.", "owwwwwwwwo", "oooowwoooo",
        "...owlo...", "...owlo...", "...owlo...", "...owlo...", "...owlo...", "...owlo...", "...oooo...",
    ], k)
    e = {"1": c(f[1]), "2": c(f[2]), "3": c(f[3]), "4": c(f[4]), "5": c(f[5]), "a": c(f[2], 110), "b": c(f[3], 160)}
    return {
        "markers/wind-arrow.png": arrow,
        "fx/ember-glow.png": from_ascii([".aba.", "ab4ba", "b454b", "ab4ba", ".aba."], e),
        "fx/ember-spark.png": from_ascii([".3.", "353", ".3."], e),
        "fx/ember-streak.png": from_ascii(["5", "4", "3", "2", "1"], e),
        "fx/ember-leaf.png": from_ascii([".32", "321", "21."], e),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    args = ap.parse_args()
    src = Path(args.src)
    cfg = json.loads((Path(__file__).parent / "sources.json").read_text())

    tiles = {}
    (ASSETS / "tiles").mkdir(parents=True, exist_ok=True)
    for name, t in cfg["tiles"].items():
        lv = tile_levels(src / t["file"], t.get("quantiles", [0.08, 0.28, 0.70, 0.92]))
        tiles[name] = pack_levels(lv)
        ramp = RAMPS[name]
        Image.fromarray(ramp[lv]).save(ASSETS / "tiles" / f"{name}.png")
    lines = [
        "// Generated by tools/art/bake.py from local renders. Do not edit by hand.",
        "// Each tile: 128x128 levels (0..4 into its fuel ramp), two 4-bit levels per byte, base64.",
        f"export const TILE_SIZE = {TILE};",
        "export const TILES = {",
        *[f"  {k}: '{v}'," for k, v in tiles.items()],
        "} as const;",
        "",
    ]
    (ROOT / "src/render/tiles.gen.ts").write_text("\n".join(lines))

    for out, s in cfg["sprites"].items():
        pal = palette_of(*s["palette"])
        if s["mode"] == "solid":
            img = solid_sprite(src / s["file"], s["width"], pal, s.get("outline", True))
            for a, b in s.get("remap", {}).items():  # swap one ramp for another, entry by entry
                arr = np.asarray(img).copy()
                for ca, cb in zip(RAMPS[a], RAMPS[b]):
                    arr[(arr[..., :3] == ca).all(-1), :3] = cb
                img = Image.fromarray(arr)
        else:
            img = glow_sprite(src / s["file"], s["width"], pal, dither=s.get("dither", False))
        (ASSETS / out).parent.mkdir(parents=True, exist_ok=True)
        img.save(ASSETS / out)
        print(out, img.size)
    for out, img in handmade().items():
        img.save(ASSETS / out)
        print(out, img.size)


if __name__ == "__main__":
    main()
