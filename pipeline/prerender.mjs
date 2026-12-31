// League In 5: pre-render static HTML pages.
//
// The site draws itself in the browser (app.js). Search engines and social apps often
// don't run that JavaScript, so they only see "Loading today's edition...".
// This script runs the real app.js once per page (home, 32 teams, each week) inside a
// fake browser (jsdom) and saves the finished HTML, plus per-page titles, descriptions,
// share-card tags, canonical links, sitemap.xml and robots.txt.
//
// app.js still runs for real visitors and redraws the same content with fresh data, so
// nothing about the design or behaviour changes.
//
// Usage (from the repo root):   npm --prefix pipeline ci && node pipeline/prerender.mjs
// It is safe to run repeatedly: output is rebuilt from index.html + stories.json + data/.

import { JSDOM } from "jsdom";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://leaguein5.com";
const SEO_START = "<!--seo:start-->";
const SEO_END = "<!--seo:end-->";

const read = p => fs.readFileSync(path.join(ROOT, p), "utf8");
const readJson = p => { try { return JSON.parse(read(p)); } catch { return null; } };

const SHELL = read("index.html");
const APP_JS = read("app.js");
const DATA = readJson("stories.json");
const SCHEDULES = readJson("data/schedules.json");
if (!DATA) throw new Error("stories.json is missing or not valid JSON");
if (!/<main id="app"[^>]*>[\s\S]*?<\/main>/.test(SHELL)) throw new Error('index.html has no <main id="app"> block');
if (!SHELL.includes(SEO_START) || !SHELL.includes(SEO_END)) throw new Error("index.html is missing the <!--seo:start--> / <!--seo:end--> markers");

// ---------- small helpers ----------
const escAttr = s => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const clip = (s, n = 158) => {
  s = String(s).replace(/\s+/g, " ").trim();
  if (s.length <= n) return s;
  return s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…";
};
const noEnd = s => String(s).trim().replace(/[.!?:;,\s]+$/, "");
const ld = obj => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;
const shortDate = DATA.date
  ? new Date(DATA.date + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
  : "today";

// ---------- render one route in a fake browser ----------
// Always start from an empty "Loading" page, even when index.html already holds a pre-rendered
// home page from an earlier run. Otherwise we could capture stale content instead of the new render.
const BLANK_SHELL = SHELL.replace(/(<main id="app"[^>]*>)[\s\S]*?(<\/main>)/,
  (_, a, b) => `${a}\n  <div class="loading">Loading today's edition…</div>\n${b}`);

async function render(urlPath) {
  const dom = new JSDOM(BLANK_SHELL, { url: SITE + urlPath, runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.scrollTo = () => {};
  w.Element.prototype.scrollIntoView = function () {};
  w.fetch = async p => {
    const file = path.join(ROOT, String(p).split("?")[0]);
    // The breaking strip is live data: never bake it into the static pages.
    if (String(p).includes("breaking.json") || !fs.existsSync(file)) return { ok: false, json: async () => null };
    return { ok: true, json: async () => JSON.parse(fs.readFileSync(file, "utf8")) };
  };
  w.eval(APP_JS);
  const app = w.document.getElementById("app");
  for (let i = 0; i < 200 && (!app.children.length || app.querySelector(".loading")); i++) {
    await new Promise(r => setTimeout(r, 5));
  }
  if (app.querySelector(".loading") || !app.children.length) {
    throw new Error(`Rendering ${urlPath} did not finish (the page showed: "${app.textContent.trim().slice(0, 80)}")`);
  }
  // Read everything we need BEFORE closing the window (a closed jsdom document is emptied).
  const d = w.document;
  const out = {
    html: app.innerHTML,
    title: d.title,
    h1: (d.querySelector("h1")?.textContent || "").trim(),
    hasTop5: !!d.querySelector("#top5"),
    storyCount: d.querySelectorAll("article.story").length,
    gameCount: d.querySelectorAll(".games .game").length,
    weekH1: (d.querySelector(".week-hero h1")?.textContent || "").trim(),
    gamesPill: (d.querySelector(".week-hero .pill")?.textContent || "").trim(),
  };
  w.close();
  return out;
}

// ---------- head tags for one page ----------
function seoBlock({ title, description, canonical, image, imageAlt, jsonLd, feed }) {
  return [
    SEO_START,
    `<title>${escAttr(title)}</title>`,
    `<meta name="description" content="${escAttr(description)}">`,
    `<link rel="canonical" href="${escAttr(canonical)}">`,
    `<meta property="og:site_name" content="League In 5">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${escAttr(title)}">`,
    `<meta property="og:description" content="${escAttr(description)}">`,
    `<meta property="og:url" content="${escAttr(canonical)}">`,
    `<meta property="og:image" content="${escAttr(image)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${escAttr(imageAlt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escAttr(title)}">`,
    `<meta name="twitter:description" content="${escAttr(description)}">`,
    `<meta name="twitter:image" content="${escAttr(image)}">`,
    ...(feed ? [`<link rel="alternate" type="application/rss+xml" title="${escAttr(feed.title)}" href="${escAttr(feed.href)}">`] : []),
    ...jsonLd.map(ld),
    SEO_END,
  ].join("\n  ");
}

function buildPage(seo, appHtml) {
  return SHELL
    .replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/, () => seoBlock(seo))
    .replace(/(<main id="app"[^>]*>)[\s\S]*?(<\/main>)/, (_, a, b) => `${a}\n${appHtml}\n${b}`);
}

let written = 0, unchanged = 0;
function write(rel, content) {
  const file = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file) && fs.readFileSync(file, "utf8") === content) { unchanged++; return; }
  fs.writeFileSync(file, content);
  written++;
}

// ---------- build all pages ----------
const sitemap = []; // {loc, lastmod}
const teams = DATA.divisions.flatMap(d => d.teams.map(t => ({ ...t, division: d.name })));
const dataDay = DATA.date || new Date().toISOString().slice(0, 10);
const schedDay = (SCHEDULES?.updated || dataDay).slice(0, 10);
const crumbs = items => ({
  "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: items.map(([name, url], i) => ({ "@type": "ListItem", position: i + 1, name, item: url })),
});

// Home
{
  const r = await render("/");
  if (!/32 Teams\./.test(r.h1) || !r.hasTop5) {
    throw new Error("Home page did not render as expected");
  }
  const lead = DATA.top?.[0]?.headline ? noEnd(DATA.top[0].headline) : "";
  const description = clip(`${DATA.week ? DATA.week + " " : ""}NFL news for all 32 teams${lead ? ": " + lead : ""}. Five stories per team, updated every morning.`);
  write("index.html", buildPage({
    title: r.title,
    description,
    canonical: SITE + "/",
    image: SITE + "/og/default.png",
    imageAlt: "League In 5: 32 Teams. 5 Stories. One League.",
    feed: { title: "League In 5: top stories", href: SITE + "/feed.xml" },
    jsonLd: [
      { "@context": "https://schema.org", "@type": "WebSite", name: "League In 5", url: SITE + "/", description: "The daily NFL briefing: five stories for every one of the 32 teams, every morning." },
      { "@context": "https://schema.org", "@type": "Organization", name: "League In 5", url: SITE + "/", logo: SITE + "/logo-512.png" },
    ],
  }, r.html));
  sitemap.push({ loc: SITE + "/", lastmod: dataDay });
}

// Team pages
for (const t of teams) {
  const abbr = t.abbr.toLowerCase();
  const r = await render(`/team/${abbr}`);
  if (r.h1.toLowerCase() !== t.name.toLowerCase() || r.storyCount !== t.stories.length) {
    throw new Error(`Team page /team/${abbr} did not render as expected (heading was "${r.h1}")`);
  }
  const heads = t.stories.slice(0, 2).map(s => noEnd(s.text));
  // Lead with the day's two headlines; add the brand line only if it fits without cutting anything.
  const base = `${t.name} news, ${shortDate}: ${heads.join(". ")}.`;
  const full = `${base} Five stories every morning.`;
  const description = full.length <= 158 ? full : clip(base);
  write(`team/${abbr}.html`, buildPage({
    title: r.title,
    description,
    canonical: `${SITE}/team/${abbr}`,
    image: `${SITE}/og/${abbr}.png`,
    imageAlt: `${t.name} news from League In 5`,
    feed: { title: `${t.name} news from League In 5`, href: `${SITE}/feeds/${abbr}.xml` },
    jsonLd: [crumbs([["League In 5", SITE + "/"], [t.name, `${SITE}/team/${abbr}`]])],
  }, r.html));
  sitemap.push({ loc: `${SITE}/team/${abbr}`, lastmod: dataDay });
}

// Week pages (only if the schedule file exists)
if (SCHEDULES?.teams) {
  const weeks = [...new Set(Object.values(SCHEDULES.teams).flatMap(sc => sc.games.map(g => g.week)))].sort((a, b) => a - b);
  const weekPage = async (urlPath, rel, wkNumber) => {
    const r = await render(urlPath);
    const wk = wkNumber ?? Number((r.title.match(/Week (\d+)/) || [])[1]);
    if (!wk || !r.gameCount || (wkNumber && r.weekH1 !== `Week ${wkNumber}`)) {
      throw new Error(`Week page ${urlPath} did not render as expected`);
    }
    const games = r.gamesPill;
    const description = clip(`NFL Week ${wk} schedule${games ? ": " + games : ""}, with kickoff times, TV networks, records and final scores. Updated through the season.`);
    write(rel, buildPage({
      title: r.title,
      description,
      canonical: `${SITE}/week/${wk}`,
      image: SITE + "/og/default.png",
      imageAlt: `NFL Week ${wk} schedule from League In 5`,
      jsonLd: [crumbs([["League In 5", SITE + "/"], [`Week ${wk}`, `${SITE}/week/${wk}`]])],
    }, r.html));
    return wk;
  };
  await weekPage("/week", "week.html");         // "current week" page; points to /week/N as its canonical
  for (const n of weeks) {
    await weekPage(`/week/${n}`, `week/${n}.html`, n);
    sitemap.push({ loc: `${SITE}/week/${n}`, lastmod: schedDay });
  }
}

// Game day preview pages: /gameday (next slate) and /gameday/YYYY-MM-DD, one per day with games
if (SCHEDULES?.teams) {
  const etKey = iso => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const days = [...new Set(Object.values(SCHEDULES.teams).flatMap(sc => sc.games.map(g => etKey(g.date))))].sort();
  const dayPage = async (urlPath, rel, canonicalDay) => {
    const r = await render(urlPath);
    if (!r.gameCount || !r.h1) throw new Error(`Game day page ${urlPath} did not render as expected`);
    const day = canonicalDay || days.find(d => r.title.includes(new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric" })));
    write(rel, buildPage({
      title: r.title,
      description: clip(`NFL game day preview for ${r.h1}: ${r.gameCount} game${r.gameCount > 1 ? "s" : ""} with kickoff times, TV networks, records, injury notes and what to watch for each team.`),
      canonical: `${SITE}/gameday/${day}`,
      image: SITE + "/og/default.png",
      imageAlt: "NFL game day preview from League In 5",
      jsonLd: [crumbs([["League In 5", SITE + "/"], [r.h1, `${SITE}/gameday/${day}`]])],
    }, r.html));
  };
  await dayPage("/gameday", "gameday.html");
  for (const d of days) {
    await dayPage(`/gameday/${d}`, `gameday/${d}.html`, d);
    sitemap.push({ loc: `${SITE}/gameday/${d}`, lastmod: schedDay });
  }
}

// Playoff bracket (only if standings exist)
if (readJson("data/standings.json")?.teams) {
  const r = await render("/playoffs");
  if (!r.h1.includes("Playoff Bracket")) throw new Error("Playoff page did not render as expected");
  write("playoffs.html", buildPage({
    title: r.title,
    description: clip("NFL playoff bracket with current seeds for the AFC and NFC: wild card matchups, the 1 seed bye, and the road to the Super Bowl. Updated with the standings."),
    canonical: `${SITE}/playoffs`,
    image: SITE + "/og/default.png",
    imageAlt: "NFL playoff bracket from League In 5",
    jsonLd: [crumbs([["League In 5", SITE + "/"], ["Playoff Bracket", `${SITE}/playoffs`]])],
  }, r.html));
  sitemap.push({ loc: `${SITE}/playoffs`, lastmod: dataDay });
}

// Draft order and mock draft simulator (only if the draft file exists)
if (readJson("data/draft.json")?.board && readJson("data/standings.json")?.teams) {
  const year = readJson("data/draft.json").draftYear;
  for (const [key, h1, desc] of [
    ["draft", "Draft Order", `${year} NFL draft order with every team's picks in all seven rounds, trades included. Updates with the standings after every game.`],
    ["mock-draft", "Mock Draft Simulator", `Free ${year} NFL mock draft simulator. Pick your team, get on the clock, draft up to three rounds and get a grade to share.`],
  ]) {
    const r = await render(`/${key}`);
    if (r.h1 !== h1) throw new Error(`${key} page did not render as expected (heading was "${r.h1}")`);
    write(`${key}.html`, buildPage({
      title: r.title,
      description: clip(desc),
      canonical: `${SITE}/${key}`,
      image: SITE + "/og/default.png",
      imageAlt: `${year} NFL ${h1} from League In 5`,
      jsonLd: [crumbs([["League In 5", SITE + "/"], [h1, `${SITE}/${key}`]])],
    }, r.html));
    sitemap.push({ loc: `${SITE}/${key}`, lastmod: dataDay });
  }
}

// About and Privacy pages
for (const [key, desc] of [["about", "About League In 5: independent daily NFL coverage with five stories for each of the 32 teams, every day."], ["privacy", "League In 5 privacy policy: what we collect, how the weekly email and ads work, and how to reach us."]]) {
  const r = await render(`/${key}`);
  const label = key === "about" ? "About" : "Privacy Policy";
  if (!r.h1.includes(label)) throw new Error(`${key} page did not render as expected`);
  write(`${key}.html`, buildPage({
    title: r.title,
    description: clip(desc),
    canonical: `${SITE}/${key}`,
    image: SITE + "/og/default.png",
    imageAlt: "League In 5",
    jsonLd: [crumbs([["League In 5", SITE + "/"], [label, `${SITE}/${key}`]])],
  }, r.html));
  sitemap.push({ loc: `${SITE}/${key}`, lastmod: dataDay });
}

// Archive index and one page per past edition
const archIndex = readJson("archive/index.json");
if (archIndex?.editions?.length) {
  const r = await render("/archive");
  if (r.h1 !== "Archive") throw new Error("Archive page did not render as expected");
  write("archive.html", buildPage({
    title: r.title,
    description: clip(`Every past League In 5 edition: five stories for all 32 NFL teams, ${archIndex.editions.length} days and counting.`),
    canonical: `${SITE}/archive`,
    image: SITE + "/og/default.png",
    imageAlt: "League In 5 archive of past NFL editions",
    jsonLd: [crumbs([["League In 5", SITE + "/"], ["Archive", `${SITE}/archive`]])],
  }, r.html));
  sitemap.push({ loc: `${SITE}/archive`, lastmod: archIndex.editions[0].date });
  for (const e of archIndex.editions) {
    const er = await render(`/archive/${e.date}`);
    if (!er.storyCount || er.storyCount !== 160) throw new Error(`Archive page ${e.date} did not render as expected`);
    const lead = e.top?.[0]?.headline ? noEnd(e.top[0].headline) + ". " : "";
    write(`archive/${e.date}.html`, buildPage({
      title: er.title,
      description: clip(`${e.week ? e.week + ": " : ""}${lead}NFL news for all 32 teams from the ${e.date} League In 5 edition.`),
      canonical: `${SITE}/archive/${e.date}`,
      image: SITE + "/og/default.png",
      imageAlt: `League In 5 edition for ${e.date}`,
      jsonLd: [crumbs([["League In 5", SITE + "/"], ["Archive", `${SITE}/archive`], [e.date, `${SITE}/archive/${e.date}`]])],
    }, er.html));
    sitemap.push({ loc: `${SITE}/archive/${e.date}`, lastmod: e.date });
    // One page per top story
    const slugOf = l => String(l).toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const ed = readJson(`archive/${e.date}.json`);
    for (const s of ed?.top || []) {
      const sl = slugOf(s.label);
      const sr = await render(`/story/${e.date}/${sl}`);
      if (sr.h1 !== s.headline.trim()) throw new Error(`Story page ${e.date}/${sl} did not render as expected (heading was "${sr.h1}")`);
      const sUrl = `${SITE}/story/${e.date}/${sl}`;
      write(`story/${e.date}/${sl}.html`, buildPage({
        title: sr.title,
        description: clip(s.dek || s.headline),
        canonical: sUrl,
        image: SITE + (fs.existsSync(path.join(ROOT, `og/story/${e.date}-${sl}.png`)) ? `/og/story/${e.date}-${sl}.png` : "/og/default.png"),
        imageAlt: `${s.headline}, from League In 5`,
        jsonLd: [
          crumbs([["League In 5", SITE + "/"], ["Archive", `${SITE}/archive`], [e.date, `${SITE}/archive/${e.date}`], [s.label, sUrl]]),
          { "@context": "https://schema.org", "@type": "Article", headline: s.headline, description: s.dek || s.headline, datePublished: e.date, mainEntityOfPage: sUrl,
            publisher: { "@type": "Organization", name: "League In 5", logo: { "@type": "ImageObject", url: SITE + "/logo-512.png" } } },
        ],
      }, sr.html));
      sitemap.push({ loc: sUrl, lastmod: e.date });
    }
  }
}

// League-wide hub pages (one story category across all 32 teams)
const HUBS = {
  "biggest-story": ["Biggest Story", "Biggest story for every NFL team"],
  "injury-report": ["Injury Report", "NFL injury report for every team"],
  "player-spotlight": ["Player Spotlight", "Player spotlight for every NFL team"],
  "stat-of-the-day": ["Stat of the Day", "Stat of the day for every NFL team"],
  "whats-next": ["What's Next", "What's next for every NFL team"],
};
for (const [sl, [cat, h1]] of Object.entries(HUBS)) {
  const r = await render(`/league/${sl}`);
  if (!r.h1) throw new Error(`Hub /league/${sl} did not render`);
  const cards = (r.html.match(/class="hub-card/g) || []).length;
  if (cards !== 32) throw new Error(`Hub /league/${sl} showed ${cards} team cards instead of 32`);
  write(`league/${sl}.html`, buildPage({
    title: r.title,
    description: clip(`${h1}, ${shortDate}: all 32 teams on one page, each with a short summary and a source link. Updated every morning.`),
    canonical: `${SITE}/league/${sl}`,
    image: SITE + "/og/default.png",
    imageAlt: `${h1} from League In 5`,
    jsonLd: [crumbs([["League In 5", SITE + "/"], [cat, `${SITE}/league/${sl}`]])],
  }, r.html));
  sitemap.push({ loc: `${SITE}/league/${sl}`, lastmod: dataDay });
}

// RSS feeds: one for the league's top stories, one per team (last 7 editions)
{
  const xe = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const slugOf = l => String(l).toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const eds = (readJson("archive/index.json")?.editions || []).slice(0, 7).map(e => readJson(`archive/${e.date}.json`)).filter(Boolean);
  const feed = ({ title, link, self, description, items }) => {
    const newest = items[0]?.date || dataDay;
    return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>\n` +
      `<title>${xe(title)}</title><link>${xe(link)}</link><description>${xe(description)}</description><language>en-us</language>\n` +
      `<lastBuildDate>${new Date(newest + "T11:00:00Z").toUTCString()}</lastBuildDate><atom:link href="${xe(self)}" rel="self" type="application/rss+xml"/>\n` +
      items.map(i => `<item><title>${xe(i.title)}</title><link>${xe(i.link)}</link><guid isPermaLink="false">${xe(i.guid)}</guid>` +
        `<pubDate>${new Date(i.date + "T11:00:00Z").toUTCString()}</pubDate><category>${xe(i.cat)}</category><description>${xe(i.desc)}</description></item>`).join("\n") +
      `\n</channel></rss>\n`;
  };
  const league = eds.flatMap(ed => (ed.top || []).map(s => ({
    title: s.headline, link: `${SITE}/story/${ed.date}/${slugOf(s.label)}`, guid: `top-${ed.date}-${slugOf(s.label)}`,
    date: ed.date, cat: s.label, desc: `${s.dek || ""} Source: ${s.source?.name || ""}.`.trim(),
  })));
  write("feed.xml", feed({ title: "League In 5: top stories", link: SITE + "/", self: SITE + "/feed.xml",
    description: "The five biggest NFL stories of the day from League In 5.", items: league }));
  for (const t of teams) {
    const a = t.abbr.toLowerCase();
    const items = eds.flatMap(ed => {
      const tt = ed.divisions.flatMap(d => d.teams).find(x => x.abbr === t.abbr);
      return (tt?.stories || []).map((s, i) => ({
        title: s.text, link: `${SITE}/archive/${ed.date}#${a}`, guid: `${a}-${ed.date}-${i + 1}`,
        date: ed.date, cat: s.cat, desc: `${s.summary || ""} Source: ${s.source?.name || ""}.`.trim(),
      }));
    });
    write(`feeds/${a}.xml`, feed({ title: `${t.name} news from League In 5`, link: `${SITE}/team/${a}`, self: `${SITE}/feeds/${a}.xml`,
      description: `Five stories about the ${t.name} every morning.`, items }));
  }
}

// sitemap.xml + robots.txt
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  sitemap.map(u => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod></url>`).join("\n") + `\n</urlset>\n`;
write("sitemap.xml", xml);
write("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);

console.log(`Pre-render done: ${sitemap.length} pages in sitemap, ${written} files written, ${unchanged} unchanged.`);
