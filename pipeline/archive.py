#!/usr/bin/env python3
"""Keep a permanent copy of every daily edition.

  python3 pipeline/archive.py            copy stories.json to archive/<date>.json, rebuild archive/index.json
  python3 pipeline/archive.py --backfill also recover past editions from git history (run once, locally)

Run by .github/workflows/prerender.yml after each stories.json push. The daily story run
does not need to call it.
"""
import glob
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARCH = os.path.join(ROOT, "archive")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def save(ed):
    d = ed.get("date", "")
    if not DATE.match(d) or len(ed.get("divisions", [])) != 8:
        return False
    with open(os.path.join(ARCH, d + ".json"), "w", encoding="utf-8") as f:
        json.dump(ed, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    return True


def backfill():
    revs = subprocess.run(["git", "log", "--format=%H", "--", "stories.json"], cwd=ROOT,
                          capture_output=True, text=True, check=True).stdout.split()
    seen = set()
    for rev in revs:  # newest first, so the last edition committed for a date wins
        raw = subprocess.run(["git", "show", f"{rev}:stories.json"], cwd=ROOT, capture_output=True, text=True)
        if raw.returncode:
            continue
        try:
            ed = json.loads(raw.stdout)
        except ValueError:
            continue
        if ed.get("date") in seen:
            continue
        if save(ed):
            seen.add(ed["date"])


def build_index():
    items = []
    for p in glob.glob(os.path.join(ARCH, "????-??-??.json")):
        ed = json.load(open(p, encoding="utf-8"))
        items.append({"date": ed["date"], "week": ed.get("week", ""), "intro": ed.get("intro", ""),
                      "top": [{"label": t.get("label", ""), "headline": t.get("headline", "")} for t in ed.get("top", [])]})
    items.sort(key=lambda x: x["date"], reverse=True)
    with open(os.path.join(ARCH, "index.json"), "w", encoding="utf-8") as f:
        json.dump({"editions": items}, f, ensure_ascii=False, indent=1)
        f.write("\n")
    return len(items)


os.makedirs(ARCH, exist_ok=True)
if "--backfill" in sys.argv:
    backfill()
save(json.load(open(os.path.join(ROOT, "stories.json"), encoding="utf-8")))
print(f"Archive holds {build_index()} editions")
