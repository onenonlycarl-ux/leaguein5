#!/usr/bin/env python3
"""Make one 1200x630 share card per top story: og/story/YYYY-MM-DD-<label-slug>.png

Shown when a /story/DATE/<slug> link is posted to Facebook, X, iMessage, etc. Reads archive/*.json
(the same data the story pages render from). Cards that already exist are skipped, so the daily
run only draws the new day's five. Use --force to redraw all of them after a look change.
Needs Pillow. Reuses the fonts and helpers from make_share_images.py.
"""
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

import make_share_images as base
from make_share_images import ROOT, W, H, ORANGE, NIGHT, WHITE, SERIF, SANS, SANS_XB, wrap, brand_footer

OUT = ROOT / "og" / "story"
slug = lambda l: re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", re.sub(r"['’]", "", str(l).lower())))


def background():
    im = Image.new("RGB", (W, H), NIGHT)
    glow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(glow).ellipse((W - 640, -380, W + 260, 340), fill=70)
    glow = glow.filter(ImageFilter.GaussianBlur(100))
    return Image.composite(Image.new("RGB", (W, H), ORANGE), im, glow)


def fit_headline(d, text, max_w, max_lines, top=190, bottom=470):
    for size in range(84, 39, -4):
        f = SERIF(size)
        lines = wrap(d, text, f, max_w)
        if len(lines) <= max_lines and len(lines) * round(size * 1.14) <= bottom - top:
            return f, size, lines
    f = SERIF(40)
    return f, 40, wrap(d, text, f, max_w)[:max_lines]


def story_card(s, date, week):
    im = background()
    d = ImageDraw.Draw(im, "RGBA")
    label = s["label"].upper()
    headline = s["headline"].strip()
    big = None
    # Stat of the Day: lead with the number, set huge, and keep the rest as the headline
    m = re.match(r"^\s*([$]?[\d][\d,.]*[%]?)\s*[:.]\s*(.+)$", headline)
    if s["label"] == "Stat of the Day" and m:
        big, headline = m.group(1), m.group(2)

    d.rectangle((0, 0, 14, H), fill=ORANGE)
    d.text((64, 62), label, font=SANS_XB(30), fill=ORANGE)
    d.text((64 + d.textlength(label, font=SANS_XB(30)) + 24, 68), f"{week} · {date}" if week else date, font=SANS(22), fill=(255, 255, 255, 170))

    if big:
        size = 250 if len(big) <= 3 else 190 if len(big) <= 5 else 130
        bf = SERIF(size)
        bb = d.textbbox((0, 0), big, font=bf)
        d.text((60 - bb[0], 100 - bb[1]), big, font=bf, fill=ORANGE)
        top = 100 + (bb[3] - bb[1]) + 28
        f, size, lines = fit_headline(d, headline, W - 128, 2, top=top, bottom=H - 140)
    else:
        top = 130
        f, size, lines = fit_headline(d, headline, W - 128, 4, top=top, bottom=H - 140)
    y = top if big else 130
    for line in lines:
        d.text((64, y), line, font=f, fill=WHITE)
        y += round(size * 1.14)
    # first sentence of the dek, small, if it fits above the footer in two lines
    dek = (s.get("dek") or "").strip()
    first = re.split(r"(?<=[.!?])\s+", dek)[0] if dek else ""
    if first:
        dl = wrap(d, first, SANS(28), W - 128)
        if len(dl) <= 2 and y + 16 + len(dl) * 38 <= H - 140:
            y += 16
            for line in dl:
                d.text((64, y), line, font=SANS(28), fill=(255, 255, 255, 205))
                y += 38
    brand_footer(im, d)
    return im


def main():
    force = "--force" in sys.argv
    OUT.mkdir(parents=True, exist_ok=True)
    made = 0
    for path in sorted((ROOT / "archive").glob("????-??-??.json")):
        ed = json.loads(path.read_text())
        for s in ed.get("top") or []:
            out = OUT / f"{path.stem}-{slug(s['label'])}.png"
            if out.exists() and not force:
                continue
            story_card(s, path.stem, ed.get("week", "")).save(out, optimize=True)
            made += 1
    print(f"Wrote {made} story card(s) to {OUT}")


if __name__ == "__main__":
    main()
