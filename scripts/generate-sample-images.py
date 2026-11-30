#!/usr/bin/env python3
"""Generate placeholder SAMPLE images for the Sutarya Rugs static preview.

Every image is clearly watermarked "SAMPLE" — these are placeholders the
owner replaces with real photography via the admin panel. Deterministic:
the same slug always produces the same image (seeded by slug hash).

Usage: python3 scripts/generate-sample-images.py
Outputs: public/samples/<slug>-<1|2|3>.png (product, 720x720)
         public/samples/collection-<slug>.png (tile, 800x800)
         public/samples/hero.png (1600x1000)
         public/brand/og-default.png (1200x630)
"""

import hashlib
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "samples")
BRAND = os.path.join(ROOT, "public", "brand")

WARM = {
    "bg": (239, 237, 232),
    "sand": (227, 222, 212),
    "sanddeep": (207, 200, 186),
    "ink": (20, 20, 20),
    "terracotta": (196, 86, 45),
    "cream": (248, 244, 236),
    "rust": (168, 92, 64),
    "indigo": (63, 81, 110),
    "fawn": (206, 184, 154),
    "oat": (226, 216, 199),
    "sage": (168, 173, 143),
    "brass": (184, 148, 74),
}

PALETTES = [
    ["cream", "sand", "terracotta"],
    ["oat", "fawn", "rust"],
    ["cream", "sanddeep", "indigo"],
    ["sand", "oat", "sage"],
    ["cream", "fawn", "brass"],
    ["oat", "rust", "terracotta"],
]


def font(size: int) -> ImageFont.FreeTypeFont:
    for path in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/chinese/NotoSansSC-Regular.ttf",
    ):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def slug_seed(slug: str) -> int:
    return int(hashlib.sha256(slug.encode()).hexdigest(), 16)


def draw_rug_pattern(draw, size, palette, seed, motif):
    """Draw a woven-looking geometric pattern."""
    w, h = size
    cols = [WARM[c] for c in palette]
    draw.rectangle([0, 0, w, h], fill=cols[0])
    rng = seed
    if motif == 0:  # stripes
        band = 40 + (rng % 30)
        y = 0
        i = 0
        while y < h:
            thickness = band + (i * 13 + rng) % 25
            draw.rectangle([0, y, w, min(h, y + thickness)], fill=cols[(i + 1) % len(cols)] if i % 2 else cols[0])
            if i % 2:
                for x in range(0, w, 8):
                    shade = cols[(i + 1) % len(cols)]
                    draw.line([x, y, x, y + thickness], fill=_dim(shade, 0.92), width=1)
            y += thickness
            i += 1
    elif motif == 1:  # diamonds / kilim
        step = 72 + (rng % 24)
        for yi, y in enumerate(range(-step, h + step, step)):
            for xi, x in enumerate(range(-step, w + step, step)):
                c = cols[(xi + yi + rng) % len(cols)]
                s = step // 2
                pts = [(x + s, y), (x + step, y + s), (x + s, y + step), (x, y + s)]
                draw.polygon(pts, outline=cols[1], width=3)
                draw.polygon([(px + 18, py + 18 - s) for px, py in pts], fill=None)
                if (xi + yi) % 3 == 0:
                    inner = [(px * 0.7 + s * 0.3, py * 0.7 + s * 0.3) for px, py in pts]
                    draw.polygon(inner, fill=_dim(c, 0.9))
    else:  # blocks / craft
        step = 90 + (rng % 30)
        for yi, y in enumerate(range(0, h, step)):
            for xi, x in enumerate(range(0, w, step)):
                if (xi * 7 + yi * 3 + rng) % 4 == 0:
                    c = cols[(xi + yi) % len(cols)]
                    draw.rectangle([x + 8, y + 8, x + step - 8, y + step - 8], fill=_dim(c, 0.95), outline=cols[1], width=2)
                elif (xi + yi) % 2 == 0:
                    draw.ellipse([x + step // 4, y + step // 4, x + 3 * step // 4, y + 3 * step // 4], outline=cols[1], width=2)
    # subtle weave texture lines
    for y in range(0, h, 6):
        draw.line([0, y, w, y], fill=(255, 255, 255, 12), width=1)


def _dim(color, factor):
    return tuple(int(c * factor) for c in color)


def watermark(img, label):
    """Diagonal SAMPLE watermark + bottom label strip."""
    w, h = img.size
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)
    big = font(int(w / 7))
    text = "SAMPLE"
    bbox = odraw.textbbox((0, 0), text, font=big)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    angle = -30
    rotated = Image.new("RGBA", (tw + 40, th + 40), (0, 0, 0, 0))
    rdraw = ImageDraw.Draw(rotated)
    rdraw.text((20, 20), text, font=big, fill=(255, 255, 255, 70))
    rdraw.text((18, 18), text, font=big, fill=(20, 20, 20, 60))
    rotated = rotated.rotate(angle, expand=True)
    for x in range(-rotated.width, w + rotated.width, rotated.width + 60):
        for y in range(-rotated.height, h + rotated.height, rotated.height + 60):
            overlay.alpha_composite(rotated, (x, y))
    img = Image.alpha_composite(img.convert("RGBA"), overlay)

    # bottom label
    d = ImageDraw.Draw(img)
    strip_h = max(48, h // 10)
    d.rectangle([0, h - strip_h, w, h], fill=(20, 20, 20, 235))
    small = font(int(strip_h * 0.42))
    label = label if len(label) <= 44 else label[:41] + "..."
    tw2 = d.textbbox((0, 0), label, font=small)[2]
    d.text(((w - tw2) / 2, h - strip_h * 0.68), label, font=small, fill=(250, 249, 246, 255))
    return img


def make_tile(slug, label, size, palette=None):
    seed = slug_seed(slug)
    palette = palette or PALETTES[seed % len(PALETTES)]
    motif = seed % 3
    img = Image.new("RGB", size, WARM["bg"])
    draw = ImageDraw.Draw(img)
    pad = size[0] // 12
    inner = Image.new("RGB", (size[0] - 2 * pad, size[1] - 2 * pad), WARM["cream"])
    idraw = ImageDraw.Draw(inner)
    draw_rug_pattern(idraw, inner.size, palette, seed % 97, motif)
    img.paste(inner, (pad, pad))
    return watermark(img, label).convert("RGB")


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(BRAND, exist_ok=True)
    sys.path.insert(0, os.path.join(ROOT, "src"))
    # Slugs are mirrored here (single source of truth is sample-data.ts).
    products = [
        ("aarambh-handwoven-cotton-rug", "Aarambh Handwoven Cotton Rug"),
        ("dhaara-handwoven-durrie", "Dhaara Handwoven Durrie"),
        ("lehriya-handwoven-accent-rug", "Lehriya Handwoven Accent Rug"),
        ("himalaya-hand-knotted-wool-rug", "Himalaya Hand-Knotted Wool Rug"),
        ("pashmina-feel-wool-rug", "Pashmina Feel Wool Rug"),
        ("gulmohar-wool-rug", "Gulmohar Wool Rug"),
        ("kaalika-braided-jute-rug", "Kaalika Braided Jute Rug"),
        ("sona-woven-jute-rug", "Sona Woven Jute Rug"),
        ("mitti-jute-cotton-rug", "Mitti Jute & Cotton Rug"),
        ("sikri-geometric-kilim", "Sikri Geometric Kilim"),
        ("neelam-indigo-kilim", "Neelam Indigo Kilim"),
        ("chandan-prayer-kilim", "Chandan Prayer Kilim"),
        ("bhalu-bear-shaped-wool-rug", "Bhalu Bear-Shaped Wool Rug"),
        ("ghodi-horse-shaped-wool-rug", "Ghodi Horse-Shaped Wool Rug"),
        ("rangoli-round-kids-rug", "Rangoli Round Kids Rug"),
        ("aranya-mango-wood-bowl", "Aranya Mango Wood Bowl"),
        ("vriksh-carved-teak-panel", "Vriksh Carved Teak Panel"),
        ("kaan-teak-candle-stands", "Kaan Teak Candle Stands"),
        ("deepika-cast-brass-diya-set", "Deepika Cast Brass Diya Set"),
        ("nadi-engraved-brass-vase", "Nadi Engraved Brass Vase"),
        ("surya-brass-wall-disc", "Surya Brass Wall Disc"),
        ("megha-macrame-wall-hanging", "Megha Macrame Wall Hanging"),
        ("katha-woven-wall-panel", "Katha Woven Wall Panel"),
        ("jharokha-embroidered-hanging", "Jharokha Embroidered Hanging"),
        ("bhoj-block-print-table-runner", "Bhoj Block-Print Table Runner"),
        ("annada-woven-napkin-set", "Annada Woven Napkin Set"),
        ("chai-brass-serving-tray", "Chai Brass Serving Tray"),
    ]
    collections = [
        "handwoven-rugs",
        "handwoven-wool-rugs",
        "jute-rugs",
        "kilim-rugs",
        "playful-wool-rugs",
        "wooden-crafts",
        "brass-handicrafts",
        "wall-hanging",
        "kitchen-dining",
    ]

    count = 0
    for slug, label in products:
        for n in (1, 2, 3):
            img = make_tile(f"{slug}-{n}", f"Sample · {label}", (720, 720))
            img.save(os.path.join(OUT, f"{slug}-{n}.png"), optimize=True)
            count += 1
    for slug in collections:
        img = make_tile(f"collection-{slug}", f"Sample · {slug.replace('-', ' ').title()}", (800, 800))
        img.save(os.path.join(OUT, f"collection-{slug}.png"), optimize=True)
        count += 1

    # Hero — wide, calmer pattern, no big label strip (keeps hero text readable)
    hero = make_tile("sutarya-hero", "Sample hero image", (1600, 1000), palette=["cream", "oat", "sand"])
    hero.save(os.path.join(OUT, "hero.png"), optimize=True)
    count += 1

    # OG default
    og = Image.new("RGB", (1200, 630), WARM["bg"])
    d = ImageDraw.Draw(og)
    d.rectangle([24, 24, 1176, 606], fill=WARM["cream"], outline=WARM["sanddeep"], width=2)
    f1 = font(84)
    f2 = font(34)
    d.text((600, 250), "Sutarya Rugs", font=f1, fill=WARM["ink"], anchor="mm")
    d.text((600, 340), "Handwoven in Bhadohi", font=f2, fill=WARM["ink"], anchor="mm")
    d.rectangle([500, 396, 700, 402], fill=WARM["terracotta"])
    og.save(os.path.join(BRAND, "og-default.png"), optimize=True)
    count += 1

    print(f"Generated {count} sample images in {OUT} and {BRAND}")


if __name__ == "__main__":
    main()
