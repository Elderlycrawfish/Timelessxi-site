#!/usr/bin/env python3
"""Builds data/nms.json (the NM Tracker) from the server's own data, so the tracker can't drift from the game.

    python3 tools/build_nms.py <timeless-server checkout>        writes data/nms.json, prints what changed

Reads, from the server:
  modules/nm_atlas/tools/make_atlas_data.py   every open-world NM the live server spawns (zone YAML with the module
                                              layers init.txt enables; content that is off, such as Wings of the
                                              Goddess, left out), its level, spawn and droplist
  modules/timed_nms/lua/timed_nms_data.lua    former lottery NMs on a fixed timer, and their cooldowns
  modules/timed_nms/lua/timed_nms_core.lua    the live compression of long cooldowns (SCALE_ABOVE, SCALE_MAX)
  scripts/combat/basic/treasure_hunter.lua    the Treasure Hunter table (the TH2 figure)
  sql/item_basic.sql, sql/item_equipment.sql  item names and gear levels

Which NMs: every NM on a fixed timer: the former lottery NMs (modules/timed_nms) and the former window NMs
(modules/fixed_nm_timers: Simurgh, Roc, Argus, Tiamat...), plus the six Land Kings (HNMs). ??? pops are left out.

Featured ("primary") drop: the highest-level piece of gear the NM drops, or its rarest item when it drops no gear.
FEATURED below keeps the choices made by hand. Rates: chance of at least one copy per kill (an item can drop from
more than one slot); an item from a "one of" group shows its share of the group roll.
The item pop-outs read data/items.json and data/icons/<id>.png (game text and icons, tools/build_items.py); the
drop's name is the item's full name from there. After a change: build_nms.py, build_items.py, build_nms.py again.
"""
import importlib.util
import json
import math
import re
import sys
import tempfile
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]
SERVER = Path(sys.argv[1] if len(sys.argv) > 1 else SITE.parent / "timeless-server").resolve()

# HNMs: the six Land Kings, listed in their own section of the page (the only NMs not on a fixed timer)
HNM = {"Adamantoise", "Aspidochelone", "Behemoth", "King_Behemoth", "Fafnir", "Nidhogg"}
# HQ kings: they replace their NQ king (a kill count and a 3 day wait), no timer of their own
HQ_KINGS = {"Tzee_Xicu_the_Manifest", "Overlord_Bakgodek", "Chariotbuster_Byakzak"}

# Featured drop chosen by hand (template key -> item id); everything else follows the rule above.
FEATURED = {
    "Nidhogg": 1320,          # Earthen Abjuration: Body (was Slice of Dragon Meat)
    "Aspidochelone": 1325,    # Aquarian Abjuration: Body (was Heavy Cuirass, an Adamantoise drop)
    "Simurgh": 15736,         # Trotter Boots
}


# Display names the server spells without apostrophes or spaces
NAME_FIX = {
    "BiGho Headtaker B": "Bi'Gho Headtaker", "BoWho Warmonger": "Bo'Who Warmonger",
    "NoMho Crimsonarmor": "No'Mho Crimsonarmor", "DeVyu Headhunter": "De'Vyu Headhunter",
    "GoBhu Gascon": "Go'Bhu Gascon", "Lamia No19": "Lamia No.19", "Bloodsucker NM": "Bloodsucker",
}

# Zone names (zone id -> name), the ones nms.json didn't already have
ZONE_FIX = {16: "Promyvion - Holla", 18: "Promyvion - Dem", 20: "Promyvion - Mea", 25: "Misareaux Coast",
            27: "Phomiuna Aqueducts", 28: "The Sacrarium", 141: "Fort Ghelsba", 143: "Palborough Mines",
            145: "Giddeus", 147: "Beadeaux", 150: "Monastic Cavern", 151: "Castle Oztroja",
            160: "Den of Rancor", 167: "Bostaunieux Oubliette", 169: "Toraimarai Canal", 173: "Korroloka Tunnel",
            177: "Ve'Lugannon Palace", 178: "The Shrine of Ru'Avitau", 192: "Inner Horutoto Ruins",
            195: "The Eldieme Necropolis", 196: "Gusgen Mines", 205: "Ifrit's Cauldron",
            29: "Riverne - Site #B01", 30: "Riverne - Site #A01", 34: "Grand Palace of Hu'Xzoi",
            157: "Middle Delkfutt's Tower", 158: "Upper Delkfutt's Tower", 184: "Lower Delkfutt's Tower", 11: "Oldton Movalpolos"}


def load_atlas():
    spec = importlib.util.spec_from_file_location("atlas", SERVER / "modules/nm_atlas/tools/make_atlas_data.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    tmp = Path(tempfile.mkdtemp())
    m.OUT = tmp / "atlas.lua"                     # don't touch the server's own copy
    argv = sys.argv
    sys.argv = ["make_atlas_data.py", "--json", str(tmp / "atlas.json")]
    try:
        m.main()
    finally:
        sys.argv = argv
    return m, json.loads((tmp / "atlas.json").read_text(encoding="utf-8"))


def timed():
    text = (SERVER / "modules/timed_nms/lua/timed_nms_data.lua").read_text(encoding="utf-8")
    core = (SERVER / "modules/timed_nms/lua/timed_nms_core.lua").read_text(encoding="utf-8")
    above = int(re.search(r"SCALE_ABOVE\s*=\s*(\d+),", core).group(1))
    mx = int(re.search(r"SCALE_MAX\s*=\s*(\d+),", core).group(1))
    mult = float(re.search(r"COOLDOWN_MULTIPLIER\s*=\s*([\d.]+),", core).group(1))
    default = int(re.search(r"DEFAULT_COOLDOWN\s*=\s*(\d+),", core).group(1))
    rows = []
    for line in text.splitlines():
        m = re.search(r"\{ zone = '([^']+)', name = '([^']+)', cooldown = (\d+), ids = \{ ([\d, ]+) \}", line)
        if m:
            c = re.search(r"content = '(\w+)'", line)
            rows.append((m.group(2), int(m.group(3)), [int(x) for x in m.group(4).split(",")], c and c.group(1)))
    return rows, above, mx, mult, default


TH = [[2400, 1500, 1000, 500, 100, 50, 10], [4800, 3000, 1200, 600, 150, 75, 20], [5600, 4000, 1500, 700, 200, 100, 30]]
BRACKETS = [2400, 1500, 1000, 500, 100, 50, 0]


def with_th(level, permille):
    """A roll's chance (per mille) with Treasure Hunter <level>, as scripts/combat/basic/treasure_hunter.lua."""
    x = permille * 10
    if x >= 10000 or x == 0:
        return permille
    b = next(i for i, v in enumerate(BRACKETS) if x >= v)
    return TH[level][b] / 10


def gear_levels():
    out = {}
    for f in [SERVER / "sql/item_equipment.sql"] + sorted((SERVER / "modules").glob("**/sql/*.sql")):
        t = f.read_text(encoding="utf-8", errors="replace")
        for m in re.finditer(r"INSERT INTO `item_equipment` VALUES \((\d+),'[^']*',(\d+),", t):
            out[int(m.group(1))] = int(m.group(2))
    return out


def item_names():
    out = {}
    for f in [SERVER / "sql/item_basic.sql"] + sorted((SERVER / "modules").glob("**/sql/*.sql")):
        t = f.read_text(encoding="utf-8", errors="replace")
        for m in re.finditer(r"INSERT INTO `item_basic` VALUES \((\d+),\d+,'([^']+)','([^']+)'", t):
            out[int(m.group(1))] = (m.group(2), m.group(3))
    return out


def rolls(drops):
    """item id -> [(chance per mille, from a group?)]"""
    out = {}
    for d in drops or []:
        if "i" in d:
            out.setdefault(d["i"], []).append((d["r"], False, d["r"]))
        for g in d.get("one") or []:
            out.setdefault(g["i"], []).append((d["r"] * g["w"] / 100, True, d["r"]))
    return out


def chance(rs, level):
    miss = 1.0
    for p, group, roll in rs:
        if group:
            p = with_th(level, roll) * p / roll if roll else 0
        else:
            p = with_th(level, p)
        miss *= 1 - p / 1000
    return round((1 - miss) * 100, 1)


def main():
    old = json.loads((SITE / "data/nms.json").read_text(encoding="utf-8"))
    old_by_id = {n["id"]: n for n in old["nms"]}
    zone_names = {}
    atlas_mod, atlas = load_atlas()
    rows, above, mx, mult, default = timed()
    names = item_names()
    shown = json.loads((SITE / "data/items.json").read_text(encoding="utf-8"))  # game names (tools/build_items.py)
    levels = gear_levels()

    # timed_nms.lua: core.init(core.inEra(data)): the longest cooldown among NMs whose expansion is on
    live_rows = [r for r in rows if atlas_mod.content_enabled(r[3])]
    longest = max(max(r[1], default) for r in live_rows)

    def scale(cd):
        if mx <= above or cd <= above or longest <= mx:
            return cd
        e = math.log(mx / above) / math.log(longest / above)
        return math.floor(above * (cd / above) ** e)

    timer = {}
    for name, cd, ids, content in live_rows:
        c = scale(cd if cd > 0 else default)
        if c <= 0:
            continue  # no cooldown in the data: stays on the lottery
        for i in ids:
            timer[i] = math.floor(c * mult)

    for n in old["nms"]:
        zone_names.setdefault((n["id"] >> 12) & 0xFFF, n["zone"])

    out = []
    for e in atlas:
        ids = [e["id"]] + (e.get("ids") or [])
        sp = e["spawn"]
        t = next((timer[i] for i in ids if i in timer), None)
        window = sp.get("timer")  # modules/fixed_nm_timers: the Atlas gives it as min = max
        if e["key"] in HQ_KINGS:
            continue
        if t is None and window and window[0] == window[1]:
            t, window = window[0], None
        king = sp.get("king")
        if t is None and not window and not king:
            continue  # lottery, ??? pop or a short plain respawn: not a camp the tracker follows
        prev = next((old_by_id[i] for i in ids if i in old_by_id), None)
        name = prev["name"] if prev else NAME_FIX.get(e["name"], e["name"])
        zone = ZONE_FIX.get(e["zone"]) or zone_names.get(e["zone"]) or e["_folder"].replace("_", " ").title()
        rs = rolls(e.get("drops"))
        pick = FEATURED.get(e["key"])
        if pick not in rs:
            pick = prev["drop"]["itemId"] if prev and prev.get("drop") and prev["drop"]["itemId"] in rs else None
        if pick is None and rs:
            gear = [i for i in rs if i in levels]
            if gear:
                pick = max(gear, key=lambda i: (levels[i], -chance(rs[i], 0), -i))
            else:
                pick = min(rs, key=lambda i: (chance(rs[i], 0), i))
        drop = None
        if pick is not None:
            drop = {"item": names.get(pick, ("", "?"))[1].replace("_", " ").title(), "itemId": pick,
                    "rate": chance(rs[pick], 0), "th2": chance(rs[pick], 2)}
            if str(pick) in shown:
                drop["item"] = shown[str(pick)].get("full") or shown[str(pick)]["name"]
        n = {
            "id": e["id"],
            "key": "_".join(w[:1].upper() + w[1:] for w in e["_folder"].split("_")) + "/" + e["key"],
            "name": name,
            "zone": zone,
            "type": "HNM" if e["key"] in HNM else "NM",
            "level": e.get("lv"),
            "respawn": t,
        }
        if window and t is None:
            n["window"] = window
        n["drop"] = drop
        out.append(n)

    out.sort(key=lambda n: (n["type"] != "HNM", n["name"]))
    prev_keys = {n["id"]: n.get("key") for n in old["nms"]}
    for n in out:
        n["key"] = prev_keys.get(n["id"], n["key"])
    doc = {"source": "Timeless-XI/timeless-server", "count": len(out), "nms": out}
    (SITE / "data/nms.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    new_ids = {n["id"] for n in out}
    gone = [n for n in old["nms"] if n["id"] not in new_ids]
    added = [n for n in out if n["id"] not in old_by_id]
    print(f"data/nms.json: {len(out)} NMs ({sum(n['type'] == 'HNM' for n in out)} HNMs)")
    print(f"  removed {len(gone)}: " + ", ".join(n["name"] for n in gone))
    print(f"  added {len(added)}: " + ", ".join(n["name"] for n in added))
    for n in out:
        p = old_by_id.get(n["id"])
        if not p:
            continue
        diffs = [k for k in ("name", "zone", "type", "level", "respawn", "drop") if p.get(k) != n.get(k)]
        if diffs:
            print("  changed", n["name"], {k: (p.get(k), n.get(k)) for k in diffs})


if __name__ == "__main__":
    main()
