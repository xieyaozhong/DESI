#!/usr/bin/env python3
"""Subset the open-source fonts each world uses down to the characters it shows.

Every world ships its own small .woff2 files, so no page loads anything from
another host. After adding text to a page, run this again, or new characters
fall back to the system font:

    pip install fonttools brotli
    python3 worlds/build-fonts.py            # all worlds
    python3 worlds/build-fonts.py overprint  # one world

Sources are downloaded once into ~/.cache/desi-worlds-fonts (or $FONT_CACHE).
All fonts are licensed under the SIL Open Font License.
"""
import os
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent
CACHE = Path(os.environ.get("FONT_CACHE", Path.home() / ".cache" / "desi-worlds-fonts"))
GOOGLE = "https://raw.githubusercontent.com/google/fonts/main/ofl/"
SOURCES = {
    "DelaGothicOne": GOOGLE + "delagothicone/DelaGothicOne-Regular.ttf",
    "NotoSansTC": GOOGLE + "notosanstc/NotoSansTC[wght].ttf",
    "Iansui": GOOGLE + "iansui/Iansui-Regular.ttf",
    "WenKaiTC": GOOGLE + "lxgwwenkaitc/LXGWWenKaiTC-Regular.ttf",
    "Cactus": GOOGLE + "cactusclassicalserif/CactusClassicalSerif-Regular.ttf",
    "Chocolate": GOOGLE + "chocolateclassicalsans/ChocolateClassicalSans-Regular.ttf",
    "Huninn": GOOGLE + "huninn/Huninn-Regular.ttf",
    "YujiBoku": GOOGLE + "yujiboku/YujiBoku-Regular.ttf",
    "ZenAntique": GOOGLE + "zenantique/ZenAntique-Regular.ttf",
    "ChironGoRound": GOOGLE + "chirongoroundtc/ChironGoRoundTC[wght].ttf",
    "ChironSung": GOOGLE + "chironsunghk/ChironSungHK[wght].ttf",
    "BodoniModa": GOOGLE + "bodonimoda/BodoniModa[opsz,wght].ttf",
    "BodoniModa-Italic": GOOGLE + "bodonimoda/BodoniModa-Italic[opsz,wght].ttf",
    "Archivo": GOOGLE + "archivo/Archivo[wdth,wght].ttf",
    "GrenzeGotisch": GOOGLE + "grenzegotisch/GrenzeGotisch[wght].ttf",
    "HankenGrotesk": GOOGLE + "hankengrotesk/HankenGrotesk[wght].ttf",
    "ShipporiB1-EB": GOOGLE + "shipporiminchob1/ShipporiMinchoB1-ExtraBold.ttf",
    "Cubic11": "https://raw.githubusercontent.com/ACh-K/Cubic-11/main/fonts/ttf/Cubic_11.ttf",
}
LATIN = "".join(chr(c) for c in range(0x20, 0x7F))

# world -> [(output name, source, axis values, extra characters)]
# "@latin" limits a font to basic Latin and digits instead of the page's text.
WORLDS = {
    "overprint": [
        ("dela", "DelaGothicOne", {}, ""),
        ("text-400", "NotoSansTC", {"wght": 400}, ""),
        ("text-700", "NotoSansTC", {"wght": 700}, ""),
    ],
    "two-tones": [
        ("chocolate", "Chocolate", {}, ""),
        ("hanken", "HankenGrotesk", {"wght": (400, 700)}, "@latin"),
    ],
    "shells": [
        ("sung-300", "ChironSung", {"wght": 300}, ""),
        ("sung-600", "ChironSung", {"wght": 600}, ""),
        ("bodoni", "BodoniModa", {"opsz": 96, "wght": 500}, "@latin"),
        ("bodoni-italic", "BodoniModa-Italic", {"opsz": 28, "wght": 450}, "@latin"),
    ],
    "lacquer": [
        ("antique", "ZenAntique", {}, ""),
        ("cactus", "Cactus", {}, ""),
    ],
    "chalkboard": [("iansui", "Iansui", {}, "")],
    "fourier-tea": [
        ("round-900", "ChironGoRound", {"wght": 900}, ""),
        ("huninn", "Huninn", {}, ""),
    ],
    "butterfly-scroll": [
        ("boku", "YujiBoku", {}, ""),
        ("wenkai", "WenKaiTC", {}, ""),
    ],
    "rule-city": [("cubic", "Cubic11", {}, "")],
    "boring-meeting": [
        ("archivo", "Archivo", {"wdth": 112, "wght": 800}, "@latin"),
        ("text-500", "NotoSansTC", {"wght": 500}, ""),
        ("text-900", "NotoSansTC", {"wght": 900}, ""),
    ],
    "rose-window": [
        ("shippori", "ShipporiB1-EB", {}, ""),
        ("text-300", "NotoSerifTC", {"wght": 400}, ""),
        ("grenze", "GrenzeGotisch", {"wght": 500}, "@latin"),
    ],
}
SOURCES["NotoSerifTC"] = GOOGLE + "notoseriftc/NotoSerifTC[wght].ttf"


def source(name):
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / f"{name}.ttf"
    if not path.exists():
        print(f"  downloading {name}")
        url = urllib.parse.quote(SOURCES[name], safe=":/")
        urllib.request.urlretrieve(url, path)
    return path


def page_text(world):
    html = (ROOT / world / "index.html").read_text(encoding="utf-8")
    html = re.sub(r"\\u\{?([0-9a-fA-F]{4,5})\}?", lambda m: chr(int(m.group(1), 16)), html)
    return "".join(sorted({c for c in html if ord(c) >= 0x20}))


def build(world):
    text = page_text(world)
    out = ROOT / world / "fonts"
    out.mkdir(exist_ok=True)
    keep = set()
    for name, src, axes, extra in WORLDS[world]:
        latin_only = extra == "@latin"
        wanted = set(LATIN + "×÷−–—…·°′″√∞≈≤≥±πφλθσρβΣ½⅓¼" if latin_only else text + LATIN + extra)
        font = TTFont(source(src))
        cmap = font.getBestCmap()
        missing = "".join(sorted(c for c in wanted if ord(c) not in cmap and not c.isspace()))
        options = subset.Options()
        options.layout_features = ["*"]
        options.flavor = "woff2"
        options.name_IDs = [0, 1, 2, 13, 14]
        options.notdef_outline = True
        options.hinting = False
        options.desubroutinize = True
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=[ord(c) for c in wanted if ord(c) in cmap])
        subsetter.subset(font)
        if axes and "fvar" in font:
            present = {a.axisTag for a in font["fvar"].axes}
            font = instancer.instantiateVariableFont(font, {k: v for k, v in axes.items() if k in present})
        target = out / f"{name}.woff2"
        font.flavor = "woff2"
        font.save(target)
        keep.add(target.name)
        cjk_missing = "".join(c for c in missing if ord(c) > 0x2E7F)
        note = f"  missing: {cjk_missing}" if cjk_missing and not latin_only else ""
        print(f"  {world}/{target.name}: {target.stat().st_size / 1024:.0f} KB{note}")
    for stale in out.glob("*.woff2"):
        if stale.name not in keep:
            stale.unlink()


if __name__ == "__main__":
    for world in sys.argv[1:] or WORLDS:
        if (ROOT / world / "index.html").exists():
            build(world)
