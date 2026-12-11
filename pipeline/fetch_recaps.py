#!/usr/bin/env python3
"""Build data/recaps.json: a short, templated recap for every finished game.

Runs on GitHub Actions right after fetch_data.py (see refresh-data.yml). No AI.
The text is built from ESPN's public scoreboard numbers (score, halftime score, overtime,
team leaders) with our own template, never ESPN's wording. Each recap links to ESPN's game page.
Finals never change, so only weeks that have a finished game and are missing a recap (plus
the latest two finished weeks, to catch late corrections) are fetched.
A recap is only written when its final score matches data/schedules.json.

Usage: python3 pipeline/fetch_recaps.py [season]      (python3 pipeline/fetch_recaps.py --selftest)
"""
import json
import os
import sys
import time
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "recaps.json")
BASE = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard"
ABBR_FIX = {"WSH": "WAS", "JAC": "JAX", "LA": "LAR"}
LEADERS = (("passingYards", "Passing"), ("rushingYards", "Rushing"), ("receivingYards", "Receiving"))


def get(url):
    last = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "leaguein5-data/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"could not fetch {url}: {last}")


def abbr(c):
    a = c.get("team", {}).get("abbreviation", "")
    return ABBR_FIX.get(a, a)


def score(c):
    try:
        return int(float(c.get("score")))
    except (TypeError, ValueError):
        return None


def periods(c):
    out = []
    for ls in c.get("linescores") or []:
        try:
            out.append(int(float(ls.get("value"))))
        except (TypeError, ValueError):
            return []
    return out


def leader_line(c, name):
    for grp in c.get("leaders") or []:
        if grp.get("name") == name and grp.get("leaders"):
            top = grp["leaders"][0]
            who = (top.get("athlete") or {}).get("shortName") or (top.get("athlete") or {}).get("displayName")
            val = top.get("displayValue")
            if who and val:
                return f"{who} {val}"
    return ""


def build_recap(ev):
    """Return (week, away, home, entry) for a finished event, or None."""
    comp = (ev.get("competitions") or [{}])[0]
    if not (comp.get("status") or ev.get("status") or {}).get("type", {}).get("completed"):
        return None
    side = {c.get("homeAway"): c for c in comp.get("competitors", [])}
    home, away = side.get("home"), side.get("away")
    if not home or not away:
        return None
    hs, as_ = score(home), score(away)
    if hs is None or as_ is None:
        return None
    week = (ev.get("week") or {}).get("number")
    hn = home.get("team", {}).get("shortDisplayName") or abbr(home)
    an = away.get("team", {}).get("shortDisplayName") or abbr(away)
    hp, ap = periods(home), periods(away)
    ot = len(hp) > 4 and len(ap) > 4
    if hs == as_:
        first = f"The {an} and {hn} tied {hs}-{as_}{' in overtime' if ot else ''}."
    else:
        (w, wn, ws, wp, op), (l, ln, ls) = ((home, hn, hs, hp, ap), (away, an, as_)) if hs > as_ else ((away, an, as_, ap, hp), (home, hn, hs))
        first = f"The {wn} beat the {ln} {ws}-{ls}{' in overtime' if ot else ''}, {'at home' if w is home else 'on the road'}."
    second = ""
    if len(hp) >= 2 and len(ap) >= 2:
        h2, a2 = sum(hp[:2]), sum(ap[:2])
        if hs == as_ or h2 == a2:
            second = f"The teams were tied {h2}-{a2} at halftime."
        else:
            lead_home = h2 > a2
            hi, lo = max(h2, a2), min(h2, a2)
            lead = hn if lead_home else an
            won_home = hs > as_
            if hs != as_ and lead_home == won_home:
                second = f"The {lead} led {hi}-{lo} at halftime and held on." if abs(hs - as_) <= 8 else f"The {lead} led {hi}-{lo} at halftime and pulled away."
            elif hs != as_:
                second = f"The {lead} led {hi}-{lo} at halftime, but the {hn if won_home else an} came back to win."
    leaders = []
    for c in (away, home):
        row = {"team": abbr(c)}
        for key, lab in LEADERS:
            v = leader_line(c, key)
            if v:
                row[lab.lower()] = v
        if len(row) > 1:
            leaders.append(row)
    url = ""
    for l in ev.get("links") or []:
        if "summary" in (l.get("rel") or []) and str(l.get("href", "")).startswith("https://"):
            url = l["href"]
            break
    if not url and ev.get("id"):
        url = f"https://www.espn.com/nfl/game/_/gameId/{ev['id']}"
    entry = {"text": " ".join(x for x in (first, second) if x), "as": as_, "hs": hs,
             "q": {"away": ap, "home": hp}, "leaders": leaders, "url": url}
    return week, abbr(away), abbr(home), entry


def selftest():
    ev = {"id": "1", "week": {"number": 13}, "competitions": [{"status": {"type": {"completed": True}}, "competitors": [
        {"homeAway": "home", "score": "24", "team": {"abbreviation": "NE", "shortDisplayName": "Patriots"},
         "linescores": [{"value": 3}, {"value": 7}, {"value": 7}, {"value": 7}],
         "leaders": [{"name": "rushingYards", "leaders": [{"displayValue": "20 CAR, 88 YDS", "athlete": {"shortName": "R. Stevenson"}}]}]},
        {"homeAway": "away", "score": "27", "team": {"abbreviation": "BUF", "shortDisplayName": "Bills"},
         "linescores": [{"value": 7}, {"value": 10}, {"value": 3}, {"value": 7}],
         "leaders": [{"name": "passingYards", "leaders": [{"displayValue": "24/36, 288 YDS, 2 TD", "athlete": {"shortName": "J. Allen"}}]}]}]}]}
    wk, a, h, e = build_recap(ev)
    assert (wk, a, h) == (13, "BUF", "NE"), (wk, a, h)
    assert e["text"].startswith("The Bills beat the Patriots 27-24, on the road."), e["text"]
    assert "led 17-10 at halftime" in e["text"], e["text"]
    assert e["leaders"][0]["passing"] == "J. Allen 24/36, 288 YDS, 2 TD" and e["leaders"][1]["rushing"].startswith("R. Stevenson")
    assert not any(ch in e["text"] for ch in "—–"), "dash in recap text"
    print("selftest OK:", e["text"])


def main():
    season = int(sys.argv[1]) if len(sys.argv) > 1 else 2026
    sched = json.load(open(os.path.join(ROOT, "data", "schedules.json"), encoding="utf-8"))
    finals = {}  # (week, away, home) -> (away score, home score)
    for home, sc in sched["teams"].items():
        for g in sc["games"]:
            if g["home"] and g["done"]:
                finals[(g["week"], g["opp"], home)] = (g["them"], g["us"])
    try:
        old = json.load(open(OUT, encoding="utf-8"))
    except Exception:  # noqa: BLE001
        old = {}
    games = dict(old.get("games", {}))
    done_weeks = sorted({k[0] for k in finals})
    todo = {w for w in done_weeks[-2:]}
    todo |= {k[0] for k in finals if f"{k[0]}-{k[1]}-{k[2]}" not in games}
    for wk in sorted(todo):
        try:
            data = get(f"{BASE}?week={wk}&seasontype=2&dates={season}&limit=100")
        except RuntimeError as e:
            print("warn:", e)
            continue
        for ev in data.get("events", []):
            try:
                r = build_recap(ev)
            except Exception as e:  # noqa: BLE001
                print("warn: skipped one game:", e)
                continue
            if not r:
                continue
            w, a, h, entry = r
            if w != wk or finals.get((w, a, h)) != (entry["as"], entry["hs"]):
                continue  # not a game we know, or the score disagrees with schedules.json
            games[f"{w}-{a}-{h}"] = entry
    new = {"season": season, "games": dict(sorted(games.items()))}
    if {k: v for k, v in old.items() if k != "updated"} == new:
        print("OK: recaps unchanged,", len(games), "games")
        return
    new["updated"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(new, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print("OK: recaps for", len(games), "games")


if __name__ == "__main__":
    selftest() if "--selftest" in sys.argv else main()
