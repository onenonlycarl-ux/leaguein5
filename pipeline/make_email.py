#!/usr/bin/env python3
"""Turn the current edition (stories.json) into the weekly Wednesday email.

  python3 pipeline/make_email.py [--force] [--unsubscribe-url URL] [--address "Street, City, ST 00000"]

The email goes out on Wednesdays to get readers ready for the weekend. The script builds it only when the
edition date is a Wednesday; on any other day it prints a note and exits without touching email/.
Use --force to build from any edition (for testing).

Writes, for the edition date YYYY-MM-DD:
  email/YYYY-MM-DD.html   inline-styled, table-based HTML (works in Gmail, Outlook, Apple Mail)
  email/YYYY-MM-DD.txt    plain-text version
  email/YYYY-MM-DD.json   {"subject", "preheader"} for the sending service
and copies of each as email/latest.*

The unsubscribe link and mailing address default to merge tags ({{unsubscribe_url}}, {{address}}).
Replace them with whatever your email service expects (or pass the flags above).
Nothing here sends mail. Run by .github/workflows/prerender.yml after each stories.json push.
"""
import argparse
import html
import json
import os
import shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://leaguein5.com"
INK, MUTED, LINE, BG, CARD = "#1c1f24", "#5d6670", "#dcdfe4", "#eef0f3", "#ffffff"
NIGHT, ORANGE, ORANGE_DK = "#0c0e11", "#ff6a1a", "#b84a00"
SERIF = "Georgia,'Times New Roman',serif"
SANS = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"

p = argparse.ArgumentParser()
p.add_argument("--force", action="store_true", help="build even if the edition is not a Wednesday")
p.add_argument("--unsubscribe-url", default="{{unsubscribe_url}}")
p.add_argument("--address", default="{{address}}")
args = p.parse_args()

ed = json.load(open(os.path.join(ROOT, "stories.json"), encoding="utf-8"))
date = ed["date"]
import datetime
if datetime.date.fromisoformat(date).weekday() != 2 and not args.force:
    print(f"Edition {date} is not a Wednesday: weekly email not built.")
    raise SystemExit(0)
e = lambda s: html.escape(str(s or ""), quote=True)
safe = lambda u: u if str(u or "").startswith(("https://", "http://")) else ""
import re
slug_of = lambda l: re.sub(r"[^a-z0-9]+", "-", l.lower().replace("'", "").replace("\u2019", "")).strip("-")
title = lambda s: " ".join(w.capitalize() if w.islower() or w.isupper() else w for w in s.split())
edition_url = f"{SITE}/archive/{date}"


def pretty_date():
    import datetime
    d = datetime.date.fromisoformat(date)
    return f"{d.strftime('%A, %B')} {d.day}"


def source(src, color):
    if not src or not src.get("name"):
        return ""
    url = safe(src.get("url"))
    name = e(src["name"])
    inner = f'<a href="{e(url)}" style="color:{color};text-decoration:underline">{name} &#8599;</a>' if url else name
    return f'<p style="margin:10px 0 0;font:13px {SANS};color:{MUTED}">Source: {inner}</p>'


def top_block(i, s):
    lead = i == 0
    bg, fg, sub, tagc = (NIGHT, "#ffffff", "#c9ced4", "#ffb27a") if lead else (CARD, INK, MUTED, ORANGE_DK)
    src = source(s.get("source"), "#ffb27a" if lead else ORANGE_DK)
    return f"""<tr><td style="padding:0 0 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{bg};border:1px solid {LINE if not lead else NIGHT};border-top:4px solid {ORANGE};border-radius:12px"><tr><td style="padding:20px 22px">
<p style="margin:0 0 8px;font:800 11px {SANS};letter-spacing:.14em;text-transform:uppercase;color:{tagc}">{e(s.get('label'))}</p>
<h2 style="margin:0 0 8px;font:700 {22 if lead else 19}px/1.25 {SERIF};color:{fg}"><a href="{SITE}/story/{date}/{slug_of(s.get('label', ''))}" style="color:{fg};text-decoration:none">{e(s.get('headline'))}</a></h2>
<p style="margin:0;font:15px/1.55 {SANS};color:{sub}">{e(s.get('dek'))}</p>{src}</td></tr></table></td></tr>"""


def team_rows():
    out = []
    for d in ed["divisions"]:
        rows = "".join(
            f'<tr><td style="padding:7px 0;border-bottom:1px solid {LINE};font:14px/1.4 {SANS};color:{MUTED}">'
            f'<a href="{SITE}/team/{e(t["abbr"].lower())}" style="color:{INK};font-weight:700;text-decoration:none">{e(title(t["name"]))}</a>'
            f'{" <span style=\"color:" + MUTED + "\">(" + e(t["record"]) + ")</span>" if t.get("record") else ""}'
            f'<br>{e(t.get("headline"))}</td></tr>' for t in d["teams"])
        out.append(f'<tr><td style="padding:18px 0 4px;font:800 11px {SANS};letter-spacing:.14em;text-transform:uppercase;color:{ORANGE_DK}">{e(d["name"])}</td></tr>{rows}')
    return "".join(out)


def week_games():
    """This week's games from data/schedules.json, grouped by ET day: [(day label, [(time, away, home, network)])]."""
    from zoneinfo import ZoneInfo
    m = re.search(r"\d+", str(ed.get("week", "")))
    try:
        sched = json.load(open(os.path.join(ROOT, "data", "schedules.json"), encoding="utf-8"))["teams"]
    except (OSError, ValueError, KeyError):
        return []
    if not m:
        return []
    names = {t["abbr"]: title(t["name"]).split()[-1] for d in ed["divisions"] for t in d["teams"]}
    games = []
    for abbr, t in sched.items():
        for g in t.get("games", []):
            if g.get("week") == int(m.group()) and g.get("home") is False:
                when = datetime.datetime.fromisoformat(g["date"].replace("Z", "+00:00")).astimezone(ZoneInfo("America/New_York"))
                games.append((when, abbr, g["opp"], g.get("network") or ""))
    games.sort()
    days = []
    for when, away, home, net in games:
        label = f"{when.strftime('%A, %B')} {when.day}"
        if not days or days[-1][0] != label:
            days.append((label, []))
        days[-1][1].append((f"{when.strftime('%I:%M %p').lstrip('0')} ET", names.get(away, away), names.get(home, home), net))
    return days


def games_block():
    days = week_games()
    if not days:
        return ""
    rows = ""
    for label, gs in days:
        rows += f'<tr><td colspan="2" style="padding:14px 0 4px;font:800 11px {SANS};letter-spacing:.14em;text-transform:uppercase;color:{ORANGE_DK}">{e(label)}</td></tr>'
        for time, away, home, net in gs:
            rows += (f'<tr><td style="padding:6px 0;border-bottom:1px solid {LINE};font:14px/1.4 {SANS};color:{INK}"><b>{e(away)}</b> at <b>{e(home)}</b></td>'
                     f'<td align="right" style="padding:6px 0;border-bottom:1px solid {LINE};font:13px/1.4 {SANS};color:{MUTED};white-space:nowrap">{e(time)}{" · " + e(net) if net else ""}</td></tr>')
    return (f'<tr><td style="background:{CARD};padding:8px 24px 16px;border-left:1px solid {LINE};border-right:1px solid {LINE}">'
            f'<h3 style="margin:0;font:700 20px {SERIF};color:{INK}">This week\'s games</h3>'
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{rows}</table></td></tr>')


def games_text():
    out = []
    for label, gs in week_games():
        out += ["", label.upper()] + [f"- {a} at {h}, {t}{', ' + n if n else ''}" for t, a, h, n in gs]
    return (["", "THIS WEEK'S GAMES"] + out + [""]) if out else []


lead_headline = ed["top"][0]["headline"].rstrip(".")
subject = f"League In 5, {ed['week']}: {lead_headline}"
preheader = f"{ed['top'][1]['headline']}. {ed['top'][2]['headline']}. Plus five stories for all 32 teams."

html_doc = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>{e(subject)}</title></head>
<body style="margin:0;padding:0;background:{BG}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">{e(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{BG}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">
<tr><td style="background:{NIGHT};border-radius:12px 12px 0 0;padding:22px 24px">
<a href="{SITE}/" style="text-decoration:none"><span style="font:700 24px {SERIF};color:#fff">League In <span style="color:{ORANGE}">5</span></span></a>
<p style="margin:4px 0 0;font:11px {SANS};letter-spacing:.14em;text-transform:uppercase;color:#9aa3ad">32 Teams · 5 Stories · One League</p></td></tr>
<tr><td style="background:{CARD};padding:24px 24px 8px;border-left:1px solid {LINE};border-right:1px solid {LINE}">
<p style="margin:0 0 6px;font:800 11px {SANS};letter-spacing:.14em;text-transform:uppercase;color:{ORANGE_DK}">Your weekly kickoff · {e(pretty_date())} · {e(ed.get('week'))}</p>
<p style="margin:0;font:16px/1.6 {SANS};color:{INK}">{e(ed.get('intro'))}</p></td></tr>
<tr><td style="background:{CARD};padding:16px 24px 8px;border-left:1px solid {LINE};border-right:1px solid {LINE}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
{''.join(top_block(i, s) for i, s in enumerate(ed['top']))}</table></td></tr>
{games_block()}
<tr><td align="center" style="background:{CARD};padding:8px 24px 24px;border-left:1px solid {LINE};border-right:1px solid {LINE}">
<a href="{edition_url}" style="display:inline-block;background:{ORANGE};color:{INK};font:700 16px {SANS};text-decoration:none;padding:14px 28px;border-radius:999px">Read all 160 stories</a>
<p style="margin:10px 0 0;font:13px {SANS};color:{MUTED}">Five stories for every team, with sources, on the web.</p></td></tr>
<tr><td style="background:{CARD};padding:0 24px 24px;border:1px solid {LINE};border-top:0;border-radius:0 0 12px 12px">
<h3 style="margin:8px 0 0;font:700 20px {SERIF};color:{INK}">Find your team</h3>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{team_rows()}</table></td></tr>
<tr><td align="center" style="padding:20px 12px;font:12px/1.6 {SANS};color:{MUTED}">
<a href="{edition_url}" style="color:{MUTED}">View in browser</a> · <a href="{SITE}/archive" style="color:{MUTED}">Past editions</a> · <a href="{e(args.unsubscribe_url)}" style="color:{MUTED}">Unsubscribe</a><br>
League In 5 is independent NFL coverage, not affiliated with the NFL or any team.<br>{e(args.address)}</td></tr>
</table></td></tr></table></body></html>
"""

txt = [f"LEAGUE IN 5 | Your weekly kickoff | {pretty_date()} | {ed.get('week', '')}", "", ed.get("intro", ""), ""]
for s in ed["top"]:
    txt += [f"{s['label'].upper()}: {s['headline']}", s.get("dek", ""), f"Source: {s['source']['name']} {s['source'].get('url', '')}", ""]
txt += games_text()
txt += [f"Read all 160 stories: {edition_url}", "", "FIND YOUR TEAM"]
for d in ed["divisions"]:
    txt += ["", d["name"].upper()] + [f"- {title(t['name'])}: {t.get('headline', '')} {SITE}/team/{t['abbr'].lower()}" for t in d["teams"]]
txt += ["", f"Unsubscribe: {args.unsubscribe_url}", args.address]

out = os.path.join(ROOT, "email")
os.makedirs(out, exist_ok=True)
files = {".html": html_doc, ".txt": "\n".join(txt) + "\n", ".json": json.dumps({"subject": subject, "preheader": preheader}, indent=1) + "\n"}
for ext, body in files.items():
    path = os.path.join(out, date + ext)
    open(path, "w", encoding="utf-8").write(body)
    shutil.copyfile(path, os.path.join(out, "latest" + ext))
print(f"Email for {date}: subject = {subject!r}, {len(html_doc) // 1024} KB html")
