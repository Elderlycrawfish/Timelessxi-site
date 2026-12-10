#!/usr/bin/env python3
"""Item text and icons for the NM Tracker's item pop-outs, read from the game's own English item DATs.

    python3 tools/build_items.py <FINAL FANTASY XI folder>      (the folder that holds ROM/)

Writes data/items.json (one entry per item data/nms.json features: name as in the game's item window, full name
as in its log, Rare/Ex, description, slot/skill and races, level and jobs) and data/icons/<id>.png (the 32x32 icon).
--check compares with the data/items.json already there instead. Reads the DATs only, never writes them.

  ROM/118/106.DAT  general items      0x0000-0x0FFF     ROM/118/109.DAT  armor     0x2800-0x3FFF
  ROM/118/107.DAT  usable items       0x1000-0x1FFF     ROM/118/108.DAT  weapons   0x4000-0x59FF
  ROM/286/73.DAT   armor (later ids)  0x5A00-0x6FFF
Each item is 0x1400 bytes, every byte rotated right 5 bits. The header (flags, type, level, slots, races, jobs,
weapon skill) comes first, then a string table: name, plural-flag, article form, plural, description. In the
description 0xEF 0x1F-0x26 is an element symbol. The icon is at +0x280 (32x32, 8-bit palette, BGRA, alpha 0-0x80, doubled).
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

SITE = Path(__file__).resolve().parents[1]
SLOT = 0x1400
DATS = [("ROM/118/106.DAT", 0x0000, 0x1000), ("ROM/118/107.DAT", 0x1000, 0x1000), ("ROM/118/109.DAT", 0x2800, 0x1800),
        ("ROM/118/108.DAT", 0x4000, 0x1A00), ("ROM/286/73.DAT", 0x5A00, 0x1600)]
DEC = bytes(((i >> 5) | (i << 3)) & 0xFF for i in range(256))
ELEMENTS = ["fire", "ice", "wind", "earth", "lightning", "water", "light", "dark"]
# The jobs of this server's era (to Treasures of Aht Urhgan): the DATs also name DNC, SCH, GEO and RUN
JOBS = ["WAR", "MNK", "WHM", "BLM", "RDM", "THF", "PLD", "DRK", "BST", "BRD", "RNG", "SAM", "NIN", "DRG", "SMN",
        "BLU", "COR", "PUP"]
SKILLS = {1: "Hand-to-Hand", 2: "Dagger", 3: "Sword", 4: "Great Sword", 5: "Axe", 6: "Great Axe", 7: "Scythe",
          8: "Polearm", 9: "Katana", 10: "Great Katana", 11: "Club", 12: "Staff", 25: "Archery", 26: "Marksmanship",
          27: "Throwing", 40: "Handbell", 41: "String Instrument", 42: "Wind Instrument", 48: "Fishing"}
SLOTS = [(0x0003, "Main"), (0x0001, "Main"), (0x0002, "Sub"), (0x0004, "Ranged"), (0x0008, "Ammo"), (0x0010, "Head"),
         (0x0020, "Body"), (0x0040, "Hands"), (0x0080, "Legs"), (0x0100, "Feet"), (0x0200, "Neck"), (0x0400, "Waist"),
         (0x1800, "Earring"), (0x6000, "Ring"), (0x8000, "Back")]
RACES = {0x1FE: "All Races", 0x002: "Hume ♂", 0x004: "Hume ♀", 0x008: "Elvaan ♂", 0x010: "Elvaan ♀",
         0x020: "Tarutaru ♂", 0x040: "Tarutaru ♀", 0x080: "Mithra", 0x100: "Galka",
         0x006: "Hume", 0x018: "Elvaan", 0x060: "Tarutaru", 0x0AA: "Male", 0x154: "Female"}


class Dats:
    def __init__(self, game):
        self.game = Path(game)
        self.files = {}

    def entry(self, iid):
        for f, base, n in DATS:
            if base <= iid < base + n:
                if f not in self.files:
                    self.files[f] = (self.game / f).read_bytes()
                d = self.files[f]
                return d[(iid - base) * SLOT:(iid - base + 1) * SLOT].translate(DEC)
        return None


def table(e):
    """(header size, [strings or numbers])"""
    for h in range(0x10, 0x50, 4):
        n = struct.unpack_from("<I", e, h)[0]
        if 1 <= n <= 9 and struct.unpack_from("<I", e, h + 4)[0] == 4 + 8 * n:
            out = []
            for k in range(n):
                o, t = struct.unpack_from("<II", e, h + 4 + 8 * k)
                if t == 0:
                    s = h + o + 28
                    out.append(e[s:e.index(b"\0", s)])
                else:
                    out.append(struct.unpack_from("<I", e, h + o)[0])
            return h, out
    raise ValueError("no string table")


def text(b):
    """Description bytes -> list of strings and {'el': element} symbols."""
    parts, cur, i = [], bytearray(), 0
    while i < len(b):
        if b[i] == 0xEF and i + 1 < len(b) and 0x1F <= b[i + 1] <= 0x26:
            if cur:
                parts.append(cur.decode("cp1252", "replace"))
                cur = bytearray()
            parts.append({"el": ELEMENTS[b[i + 1] - 0x1F]})
            i += 2
            continue
        cur.append(b[i])
        i += 1
    if cur:
        parts.append(cur.decode("cp1252", "replace"))
    return parts


SMALL = {"of", "de", "del", "the", "la"}


def full_name(short, log):
    """The name in full (the game's log form, as in "square of cheviot cloth"), capitalized like a title."""
    if log.lower() == short.lower():
        return short
    words = log.split(" ")
    return " ".join(w if (k and w in SMALL) else w[:1].upper() + w[1:] for k, w in enumerate(words))


def races(mask):
    if mask in RACES:
        return RACES[mask]
    return " ".join(RACES[b] for b in (2, 4, 8, 16, 32, 64, 128, 256) if mask & b)


def jobs(mask):
    js = [j for k, j in enumerate(JOBS, 1) if mask & (1 << k)]
    return "All Jobs" if len(js) == len(JOBS) else "/".join(js)


def icon(e):
    size = struct.unpack_from("<I", e, 0x280)[0]
    b = 0x284
    if not size or e[b] != 0x91:
        return None
    w, h, _, bpp = struct.unpack_from("<iiHH", e, b + 1 + 16 + 4)
    if (w, h, bpp) != (32, 32, 8):
        return None
    po = b + 1 + 16 + 40
    pal = np.frombuffer(e, np.uint8, 1024, po).reshape(256, 4)
    px = np.frombuffer(e, np.uint8, 1024, po + 1024).reshape(32, 32)
    rgba = np.stack([pal[px, 2], pal[px, 1], pal[px, 0],
                     np.clip(pal[px, 3].astype(int) * 2, 0, 255)], -1).astype(np.uint8)
    return Image.fromarray(np.flipud(rgba), "RGBA")


def item(d, iid):
    e = d.entry(iid)
    if e is None:
        return None, None
    h, strs = table(e)
    flags, typ = struct.unpack_from("<H", e, 4)[0], struct.unpack_from("<H", e, 0x0A)[0]
    name = strs[0].decode("cp1252")
    it = {"id": iid, "name": name, "full": full_name(name, strs[2].decode("cp1252")), "rare": bool(flags & 0x8000),
          "ex": bool(flags & 0x4000), "desc": text(strs[-1].rstrip(b"\n"))}
    if typ in (4, 5):
        level, slots, race = struct.unpack_from("<HHH", e, 0x10)
        jobmask = struct.unpack_from("<I", e, 0x18)[0]
        skill = e[0x26] if typ == 4 else 0
        if skill in SKILLS:
            head = "(" + SKILLS[skill] + ")"
        else:
            slot = next((n for m, n in SLOTS if slots & m == m), "")
            if typ == 5 and slots == 0x0002:
                slot = "Shield"
            head = "[" + slot + "]"
        it["head"] = head + " " + races(race)
        it["foot"] = "Lv." + str(level) + " " + jobs(jobmask)
    pic = icon(e)
    it["icon"] = pic is not None
    return it, pic


def main():
    game = sys.argv[1]
    d = Dats(game)
    path = SITE / "data/items.json"
    have = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    want = sorted({n["drop"]["itemId"] for n in json.loads((SITE / "data/nms.json").read_text(encoding="utf-8"))["nms"]
                   if n.get("drop")})
    check = "--check" in sys.argv
    bad = 0
    out = {}
    for iid in want:
        it, pic = item(d, iid)
        if it is None:
            print("not in the item DATs:", iid)
            continue
        if check and str(iid) in have and {k: v for k, v in have[str(iid)].items() if k != "full"} != \
                {k: v for k, v in it.items() if k != "full"}:
            bad += 1
            print("differs", iid, have[str(iid)], it)
        out[str(iid)] = it
        if not check and pic is not None and not (SITE / "data/icons" / f"{iid}.png").exists():
            pic.save(SITE / "data/icons" / f"{iid}.png")
    if check:
        print(f"{bad} of {len([i for i in want if str(i) in have])} existing entries differ")
        return
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"data/items.json: {len(out)} items ({len(set(out) - set(have))} new, {len(set(have) - set(out))} dropped)")


if __name__ == "__main__":
    main()
