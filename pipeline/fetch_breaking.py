#!/usr/bin/env python3
"""Update data/breaking.json (the site's "Breaking" strip) from ESPN's public NFL news feed.

Runs on GitHub Actions every 15 minutes (see .github/workflows/breaking.yml). No AI involved.

How it stays safe:
  * It only picks stories whose headline matches a narrow set of event words (trade, injured reserve,
    suspension, release, coaching change, big signing) and skips opinion, picks and preview pieces.
  * It never copies ESPN's headline or summary. The line shown on the site is built from a fixed template:
    "Trade: Player Name (Colts)". The link goes to ESPN.
  * An item needs a team, an https link and a publish time within the last 6 hours.
  * Items expire after 24 hours. At most 3 are shown.
  * If ESPN is unreachable or sends something unexpected, the file is left exactly as it was.
  * Kill switch: set "enabled": false in data/breaking.json and the strip disappears. The script keeps the flag.

Usage: python3 pipeline/fetch_breaking.py [--sample path/to/espn_news.json]
"""
import json
import os
import re
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "breaking.json")
URL = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?limit=50"
FRESH = timedelta(hours=6)     # how recent a story must be to be picked up
LIFETIME = timedelta(hours=24)  # how long an item stays on the site
MAX_ITEMS = 3
ABBR_FIX = {"WSH": "WAS", "JAC": "JAX", "LA": "LAR"}

# (label, pattern). The first match wins.
KINDS = [
    ("Coaching change", r"\b(fires?|fired|hires?|hired|parts? ways with|names?) .{0,40}\b(head coach|coordinator|general manager|gm)\b|\b(head coach|coordinator|general manager|gm)\b.{0,40}\b(fired|hired|parts? ways|resigns?|steps? down)\b"),
    ("Trade", r"\b(trade[sd]?|trading|acquires?|acquired)\b"),
    ("Injury", r"\b(placed on (injured reserve|ir)|season-ending|out for the season|ruled out for the season|torn (acl|achilles|pectoral)|fractured|broken (leg|ankle|foot|collarbone|arm))\b"),
    ("Suspension", r"\b(suspend(s|ed)?|suspension)\b"),
    ("Roster move", r"\b(releases?|released|waives?|waived)\b"),
    ("Signing", r"\b(signs?|agrees? to|extension)\b.{0,60}\b(million|\$|year)\b"),
]
SKIP = re.compile(r"\b(mock drafts?|power rankings?|fantasy|odds|best bets?|best picks?|pick'?em|predictions?|grades?|live|recap|preview|"
                  r"what to know|takeaways|winners and losers|rumou?rs?|could|might|should|would|candidates?|"
                  r"practice squad|watch|podcast|video)\b", re.I)


def get(url):
    last = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "leaguein5-breaking/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(2 * (attempt + 1))
    print(f"WARN: could not fetch ESPN news ({last}); leaving breaking.json unchanged")
    sys.exit(0)


def team_lookup():
    """name -> abbr for all 32 teams, from the current edition."""
    ed = json.load(open(os.path.join(ROOT, "stories.json"), encoding="utf-8"))
    out = {}
    for d in ed["divisions"]:
        for t in d["teams"]:
            out[t["name"].lower()] = t["abbr"]
    return out


def nickname(abbr, names):
    for n, a in names.items():
        if a == abbr:
            return n.split()[-1].title()
    return abbr


def parse_time(s):
    try:
        return datetime.fromisoformat(str(s).replace("Z", "+00:00")).astimezone(timezone.utc)
    except ValueError:
        return None


def candidates(payload, names, now):
    found = []
    for a in payload.get("articles", []) if isinstance(payload, dict) else []:
        headline = str(a.get("headline", ""))
        text = f"{headline} {a.get('description', '')}".lower()
        url = ((a.get("links") or {}).get("web") or {}).get("href", "")
        pub = parse_time(a.get("published"))
        if not headline or not url.startswith("https://") or not pub or now - pub > FRESH or pub > now + timedelta(minutes=5):
            continue
        if SKIP.search(headline) or a.get("premium"):
            continue
        kind = next((label for label, pat in KINDS if re.search(pat, text, re.I)), None)
        if not kind:
            continue
        teams, people = [], []
        for c in a.get("categories", []) or []:
            if c.get("type") == "team":
                t = c.get("team") or {}
                abbr = ABBR_FIX.get(t.get("abbreviation", ""), t.get("abbreviation", ""))
                if abbr not in names.values():
                    abbr = names.get(str(c.get("description", "")).lower(), "")
                if abbr and abbr not in teams:
                    teams.append(abbr)
            elif c.get("type") == "athlete" and c.get("description"):
                if c["description"] not in people:
                    people.append(c["description"])
        if not teams or len(teams) > 2:
            continue
        who = " and ".join(people[:2])
        nicks = " and ".join(nickname(t, names) for t in teams)
        line = f"{kind}: {who} ({nicks})" if who else f"{kind}: {nicks}"
        found.append({
            "id": str(a.get("id") or url),
            "kind": kind,
            "headline": line,
            "teams": teams,
            "source": {"name": "ESPN", "url": url},
            "published": pub.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "expires": (pub + LIFETIME).strftime("%Y-%m-%dT%H:%M:%SZ"),
        })
    return found


def main():
    now = datetime.now(timezone.utc)
    current = {"enabled": True, "items": []}
    if os.path.exists(OUT):
        try:
            current = json.load(open(OUT, encoding="utf-8"))
        except ValueError:
            pass
    if current.get("enabled") is False:
        print("Breaking strip is switched off (enabled: false); nothing to do")
        return
    if "--sample" in sys.argv:
        payload = json.load(open(sys.argv[sys.argv.index("--sample") + 1], encoding="utf-8"))
    else:
        payload = get(URL)
    if not isinstance(payload, dict) or "articles" not in payload:
        print("WARN: unexpected ESPN response shape; leaving breaking.json unchanged")
        return
    names = team_lookup()
    keep = [i for i in current.get("items", []) if (parse_time(i.get("expires")) or now) > now]
    have = {i["id"] for i in keep}
    items = keep + [c for c in candidates(payload, names, now) if c["id"] not in have]
    items.sort(key=lambda i: i["published"], reverse=True)
    result = {"enabled": True, "items": items[:MAX_ITEMS]}
    if result == current:
        print("No change")
        return
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"Wrote {len(result['items'])} breaking item(s)")


main()
