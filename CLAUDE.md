# League In 5 (leaguein5.com)

Static site on Cloudflare Pages, auto-deployed from `main`. The whole site renders
from `stories.json`; a daily edition changes only that file.

To publish or refresh an edition, follow `pipeline/PIPELINE.md` exactly, and run
`python3 pipeline/validate.py` before every push. Don't change index.html, app.js
or styles.css unless Carl asks for a design change.

`data/standings.json` and `data/schedules.json` are refreshed by the GitHub Actions job in
`.github/workflows/refresh-data.yml` (script: `pipeline/fetch_data.py`). The daily story run
never edits them.

When you change app.js or styles.css, also bump the `?v=` number on their tags in index.html so
browsers fetch the new copy instead of an old cached one.

## Pre-rendered pages (for search engines and link previews)

The site draws itself in the browser, so crawlers and social apps used to see an empty page.
`pipeline/prerender.mjs` runs the real `app.js` in a fake browser and saves finished HTML plus
per-page titles, descriptions, share-card tags and canonical links.

- Generated files, never edit by hand: `league/*.html`, `feeds/*.xml`, `feed.xml`, `story/**/*.html`, `team/*.html`, `week.html`, `week/*.html`, `gameday.html`, `gameday/*.html`, `sitemap.xml`,
  `robots.txt`, and the text between `<main id="app">` and `</main>` and between the
  `<!--seo:start-->` and `<!--seo:end-->` markers in `index.html`.
- The daily story run does NOT run it. Pushing `stories.json` triggers
  `.github/workflows/prerender.yml`, and the 3-hourly data refresh runs it too. Both commit the result.
- After changing `app.js`, `styles.css` or the rest of `index.html`, the same workflow rebuilds
  the pages on push. To run it by hand: `npm --prefix pipeline ci && node pipeline/prerender.mjs`.
- `og/*.png` are the 1200x630 share images (made by `pipeline/make_share_images.py`, only rerun if
  the look changes). `og/story/YYYY-MM-DD-<slug>.png` are the per-top-story cards, drawn by `pipeline/make_story_cards.py`
  (needs Pillow; skips cards that exist, `--force` redraws). The prerender workflow runs it and commits new cards; generated, never edit by hand.
- Keep the `<!--seo:start-->` / `<!--seo:end-->` markers and the `<main id="app" ...>` tag in
  `index.html`; the script stops with an error if they are missing.

## Archive of past editions

`pipeline/archive.py` saves every edition as `archive/YYYY-MM-DD.json` and rebuilds `archive/index.json`
(`--backfill` recovers older ones from git history). The prerender workflow runs it automatically after each
`stories.json` push, so the daily story run still only changes `stories.json`. Pages: `/archive` and
`/archive/YYYY-MM-DD` (pre-rendered to `archive.html` and `archive/*.html`; generated, never edit by hand).
`playoffs.html` is the pre-rendered `/playoffs` bracket page.

## Weekly email (Wednesdays)

`pipeline/make_email.py` turns `stories.json` into the weekly email, built only when the edition date is a Wednesday (other days it exits quietly; `--force` overrides for testing). It gets readers ready for the week headed into the weekend, with a "This week's games" list (Thursday to Monday, ET, from `data/schedules.json`): `email/YYYY-MM-DD.html`, `.txt` and `.json`
(subject and preheader), plus `email/latest.*` (always the most recent Wednesday). The prerender workflow runs it after each `stories.json` push.
It only builds the files; nothing sends them yet. The unsubscribe link and mailing address are merge tags
(`{{unsubscribe_url}}`, `{{address}}`) until a sending service is chosen. Generated, never edit by hand.

## Top story pages

Each edition's five top stories get their own page at `/story/YYYY-MM-DD/<label-slug>` (for example
`/story/2026-12-07/biggest-story`; slugs are `biggest-story`, `injury-watch`, `player-spotlight`,
`stat-of-the-day`, `whats-next`). They render from `archive/YYYY-MM-DD.json` and are pre-rendered to
`story/*/*.html` by the same workflow (generated, never edit by hand). Top-story headlines on the home
page, edition pages and the daily email link to them.

## Breaking strip

`data/breaking.json` drives the orange "Breaking" strip on the home page and matching team pages. It is written by
`pipeline/fetch_breaking.py`, run every 15 minutes on game days only (Thu, Sun, Mon, plus Saturdays in Dec and Jan; schedule in the workflow, or run it by hand from the Actions tab) by `.github/workflows/breaking.yml` (no AI). It reads ESPN's NFL news
feed, keeps only trade, injury-reserve, suspension, release, coaching-change and big-signing stories, and builds the
line from a template (never ESPN's own wording) with a link to ESPN. Max 3 items, each expires after 24 hours.
Kill switch: set `"enabled": false` in the file. The daily story run never edits it, and the prerender step ignores
it (the browser loads it live). Each change is one commit to main, which triggers one Cloudflare Pages build.

## My Team, league hubs and RSS

- **My Team:** the browser remembers one team in `localStorage` (`li5team`, also set by the signup form and the
  "Make this my team" button on team pages). The home page shows that team's five stories and next game at the top.
- **League hubs:** `/league/biggest-story`, `/injury-report`, `/player-spotlight`, `/stat-of-the-day`, `/whats-next` show one
  story category for all 32 teams (rendered from `stories.json`, pre-rendered to `league/*.html`).
- **RSS:** `/feed.xml` (top stories) and `/feeds/<abbr>.xml` (each team), covering the last 7 editions. Built by
  `pipeline/prerender.mjs` from `archive/*.json`; items link to `/story/...` or `/archive/DATE#abbr`.

## Game day previews

`/gameday` (next slate) and `/gameday/YYYY-MM-DD` show one day of games (ET) with kickoff, network, records and, for each
team's next game, its Injury Report headline and What's Next summary from the current `stories.json` edition (links to
the original sources). Built in `app.js` (`renderGameDay`) from `data/schedules.json`, `data/standings.json` and
`stories.json`; pre-rendered to `gameday.html` and `gameday/*.html` (generated, never edit by hand). The home page
game strip and the Week page day headings link to them.

## Game recaps

`pipeline/fetch_recaps.py` (run by the same refresh-data job, right after `fetch_data.py`; a failure there does not stop the refresh) writes
`data/recaps.json`: for every finished game, a templated recap (final score, halftime lead, overtime, top passer, rusher and
receiver) built from ESPN's public scoreboard numbers in our own wording, plus a link to ESPN's game page. It only writes a recap
whose score matches `data/schedules.json`. `app.js` (`recapBlock`) shows it on finished games on `/week/N` and `/gameday/DATE`;
the prerender step bakes it into those pages. The daily story run never edits it. Self-test: `python3 pipeline/fetch_recaps.py --selftest`.

## Live scores (game day pages)

`functions/api/live.js` is a Cloudflare Pages Function (the only server code on the site; Pages deploys `functions/`
automatically from `main`). It fetches ESPN's public NFL scoreboard, trims it with `functions/_lib/espn.js`
(`parseScoreboard`), and caches the answer at the edge for 20 seconds. `renderGameDay` in `app.js` polls `/api/live`
every 45 seconds, only on today's `/gameday/<today>` page and only while the tab is visible, and adds a "Live" line
(quarter, clock, score) or a final score to each card. Any failure leaves the normal preview untouched. The prerender
step never polls. Pages Functions have a daily request allowance on the free plan; if traffic outgrows it, move the
function to a Worker. The daily story run never touches any of this.

## Draft order and mock draft

`/draft` (order plus every team's picks), the "draft picks" block on team pages and `/mock-draft` (the simulator) are drawn by
`app.js` and pre-rendered to `draft.html` and `mock-draft.html` (generated, never edit by hand). The order is computed in the
browser from `data/standings.json` and `data/schedules.json`, so it follows the 3-hourly refresh with no extra work: non-playoff
teams by record then strength of schedule, playoff teams by projected exit (better record wins), tied teams rotating each round.

`data/draft.json` is edited by hand (or by Claude when Carl asks); the daily story run never edits it. It holds `trades`
(round -> original team -> current owner), `needs`, the prospect `board` in rank order (a blend of the `boardSources`) and `updated`.
Refresh it after trades, after the deadline for underclassmen to declare, and after the combine. The playoffs are not in
`data/schedules.json`, so once they start set `order` to the official 32 original owners in round 1 order; an empty list means
"use the projection". The simulator runs up to three rounds because compensatory picks change the numbering after that.
