// League In 5: renders the site from /stories.json.
// To publish a new edition, only stories.json changes. The design stays the same.

const COLORS = {
  ARI:["#97233F","#4a0f20"], ATL:["#A71930","#1a1a1a"], BAL:["#241773","#0d0833"], BUF:["#00338D","#C60C30"],
  CAR:["#0085CA","#101820"], CHI:["#0B162A","#C83803"], CIN:["#FB4F14","#1a1a1a"], CLE:["#311D00","#FF3C00"],
  DAL:["#003594","#041E42"], DEN:["#FB4F14","#002244"], DET:["#0076B6","#3b4650"], GB:["#203731","#FFB612"],
  HOU:["#03202F","#A71930"], IND:["#002C5F","#3d5a80"], JAX:["#006778","#101820"], KC:["#E31837","#7a0c1c"],
  LV:["#2b2b2b","#000000"], LAC:["#0080C6","#002244"], LAR:["#003594","#a88a2a"], MIA:["#008E97","#FC4C02"],
  MIN:["#4F2683","#FFC62F"], NE:["#002244","#C60C30"], NO:["#9a7d3e","#101820"], NYG:["#0B2265","#A71930"],
  NYJ:["#125740","#0a2e22"], PHI:["#004C54","#0a2a2e"], PIT:["#101820","#FFB612"], SF:["#AA0000","#8a6d3b"],
  SEA:["#002244","#69BE28"], TB:["#D50A0A","#34302B"], TEN:["#0C2340","#4B92DB"], WAS:["#5A1414","#FFB612"]
};

const app = document.getElementById("app");
let DATA = null;
// After a page draws: scroll to the top and, when the visitor navigated inside the site, move focus to the
// heading so screen readers announce the new page (the page itself is not a live region).
let NAVIGATED = false;
function afterRender() {
  window.scrollTo(0, 0);
  if (!NAVIGATED) return;
  NAVIGATED = false;
  const h = app.querySelector("h1");
  if (h) { h.setAttribute("tabindex", "-1"); h.focus({preventScroll: true}); }
}
// Archive, edition and story pages load their data after the page is pre-built. Keep the pre-built page on
// screen while that happens instead of flashing a "Loading" message (which also shifted the layout).
function showLoading(msg) {
  if (!app.querySelector(".team-hero")) app.innerHTML = `<div class="loading">${msg}</div>`;
}


const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const slug = abbr => abbr.toLowerCase();
const title = s => String(s).toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
const badge = (abbr, cls = "") => `<i class="badge${cls ? " " + cls : ""}" style="${colorVars(abbr)}" aria-hidden="true">${esc(abbr)}</i>`;
const colorVars = abbr => { const [a,b] = COLORS[abbr] || ["#333","#111"]; return `--c1:${a};--c2:${b}`; };
const safeUrl = u => /^https?:\/\//i.test(u || "") ? u : "";
const sourceLink = src => {
  if (!src) return "";
  const name = typeof src === "string" ? src : src.name;
  const url = typeof src === "string" ? "" : safeUrl(src.url);
  if (!name) return "";
  return `<p class="source">Source: ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener nofollow">${esc(name)} ↗</a>` : esc(name)}</p>`;
};
const storySlug = l => String(l).toLowerCase().replace(/['\u2019]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const storyUrl = (date, label) => `/story/${date}/${storySlug(label)}`;
const topHead = (date, s) => date ? `<h3><a href="${storyUrl(date, s.label)}" data-link>${esc(s.headline)}</a></h3>` : `<h3>${esc(s.headline)}</h3>`;
// ---- Share buttons (Share opens the phone's share sheet where there is one; otherwise it copies the link) ----
const SITE_URL = "https://leaguein5.com";
const ICON_SHARE = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M12 3v13"/><path d="M7 8l5-5 5 5"/></svg>`;
const ICON_COPY = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="1"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/></svg>`;
const shareBar = (path, text) => `<div class="share-bar" data-share-url="${esc(SITE_URL + path)}" data-share-text="${esc(text)}"><button type="button" class="share-btn share-main" data-share>${ICON_SHARE}<span aria-live="polite">Share</span></button><button type="button" class="share-btn" data-copy>${ICON_COPY}<span aria-live="polite">Copy link</span></button></div>`;
function copyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text).then(() => true, () => false);
  try {
    const t = document.createElement("textarea");
    t.value = text; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.opacity = "0";
    document.body.appendChild(t); t.select();
    const ok = document.execCommand("copy"); t.remove();
    return Promise.resolve(ok);
  } catch (e) { return Promise.resolve(false); }
}

// ---- Team accent: the brighter team color, lightened until it reads on the dark cards (4.5:1) ----
function accentOf(abbr) {
  const [a, b] = COLORS[abbr] || ["#ff6a1a", "#ff6a1a"];
  const ch = (h, i) => parseInt(h.slice(i, i + 2), 16);
  const lum = h => [1, 3, 5].map(i => ch(h, i) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [.2126, .7152, .0722][i], 0);
  const mix = (h, t) => "#" + [1, 3, 5].map(i => Math.round(ch(h, i) + (255 - ch(h, i)) * t).toString(16).padStart(2, "0")).join("");
  const base = lum(a) >= lum(b) ? a : b, bg = lum("#13171c");
  for (let t = 0; t <= 1; t += .05) { const m = mix(base, t); if ((lum(m) + .05) / (bg + .05) >= 4.5) return m; }
  return "#ffffff";
}
const accentVars = abbr => `${colorVars(abbr)};--acc:${accentOf(abbr)}`;
const allTeams = () => DATA.divisions.flatMap(d => d.teams.map(t => ({...t, division:d.name, conf:d.conf})));

function editionLabel() {
  const parts = [];
  if (DATA.date) {
    const d = new Date(DATA.date + "T12:00:00");
    parts.push(d.toLocaleDateString("en-US", {weekday:"long", month:"long", day:"numeric"}));
  }
  if (DATA.week) parts.push(DATA.week);
  return parts.join(" · ");
}

function teamCard(t) {
  return `<a class="team-card" href="/team/${slug(t.abbr)}" data-link style="${colorVars(t.abbr)}">
    <div class="team-band"><span class="abbr">${esc(t.abbr)}</span>${t.record ? `<span class="rec">${esc(t.record)}</span>` : ""}</div>
    <div class="team-body">
      <h3>${esc(title(t.name))}</h3>
      <p>${esc(t.headline)}</p>
      <div class="meta"><span>${t.stories.length} stories</span><span class="go">Read →</span></div>
    </div>
  </a>`;
}

// ---- standings and schedules (data/*.json, refreshed by GitHub Actions) ----
let STANDINGS = null, SCHEDULES = null, BREAKING = null, RECAPS = null;
// Breaking strip (data/breaking.json, written by pipeline/fetch_breaking.py). Hidden when switched off, empty or expired.
function breakingStrip(abbr) {
  if (!BREAKING || BREAKING.enabled === false) return "";
  const now = Date.now();
  const items = (BREAKING.items || []).filter(i => i && i.headline && safeUrl(i.source?.url) && !(Date.parse(i.expires) < now)
    && (!abbr || (i.teams || []).includes(abbr)));
  if (!items.length) return "";
  return `<aside class="breaking" aria-label="Breaking news"><div class="wrap breaking-in"><span class="breaking-pill">Breaking</span>
    <ul>${items.map(i => `<li><a href="${esc(safeUrl(i.source.url))}" target="_blank" rel="noopener nofollow">${esc(i.headline)}<span class="breaking-src"> ${esc(i.source.name || "")} ↗</span></a></li>`).join("")}</ul></div></aside>`;
}
const recStr = s => `${s.w}-${s.l}${s.t ? "-" + s.t : ""}`;
const pctOf = s => { const g = s.w + s.l + s.t; return g ? (s.w + s.t / 2) / g : 0; };
const pctStr = s => { const p = pctOf(s); return p === 1 ? "1.000" : p.toFixed(3).replace(/^0/, ""); };
const byRank = (a, b) => (pctOf(b[1]) - pctOf(a[1])) || ((b[1].pf - b[1].pa) - (a[1].pf - a[1].pa));
const teamName = abbr => { const t = allTeams().find(x => x.abbr === abbr); return t ? title(t.name) : abbr; };
const nick = abbr => teamName(abbr).split(" ").slice(-1)[0];
const sampleNote = () => (STANDINGS?.sample || SCHEDULES?.sample) ? `<p class="data-note sample">Sample numbers for layout preview only.</p>` : "";
const updatedNote = () => {
  const u = STANDINGS?.updated; if (!u) return "";
  const d = new Date(u);
  return `<p class="data-note">Updated ${d.toLocaleString("en-US", {month:"short", day:"numeric", hour:"numeric", minute:"2-digit", timeZone:"America/New_York"})} ET</p>`;
};

function standingsTable(abbrs, {seeds=false, cut=0, highlight=""} = {}) {
  if (!STANDINGS) return "";
  let rows = abbrs.filter(a => STANDINGS.teams[a]).map(a => [a, STANDINGS.teams[a]]);
  if (seeds && rows.every(r => r[1].seed)) rows.sort((a, b) => a[1].seed - b[1].seed); else rows.sort(byRank);
  if (!rows.length) return "";
  return `<div class="table-wrap"><table class="stand">
    <thead><tr>${seeds ? "<th class=\"n\">#</th>" : ""}<th class="l">Team</th><th>W-L-T</th><th>PCT</th><th class="hide-sm">PF</th><th class="hide-sm">PA</th><th class="hide-sm">Diff</th><th class="hide-sm">Strk</th></tr></thead>
    <tbody>${rows.map(([a, s], i) => `<tr class="${a === highlight ? "me" : ""}${cut && i === cut ? " cut" : ""}" style="${colorVars(a)}">
      ${seeds ? `<td class="n">${i + 1}</td>` : ""}<td class="l"><a href="/team/${slug(a)}" data-link>${badge(a)}${esc(teamName(a))}</a></td>
      <td>${recStr(s)}</td><td>${pctStr(s)}</td><td class="hide-sm">${s.pf}</td><td class="hide-sm">${s.pa}</td><td class="hide-sm">${s.pf - s.pa > 0 ? "+" : ""}${s.pf - s.pa}</td><td class="hide-sm">${esc(s.streak)}</td></tr>`).join("")}</tbody>
  </table></div>`;
}

const fmtDay = iso => new Date(iso).toLocaleDateString("en-US", {weekday:"short", month:"short", day:"numeric", timeZone:"America/New_York"});
const fmtTime = iso => new Date(iso).toLocaleTimeString("en-US", {hour:"numeric", minute:"2-digit", timeZone:"America/New_York"});

function scheduleTable(abbr) {
  const sc = SCHEDULES?.teams?.[abbr];
  if (!sc) return "";
  const rows = [...sc.games.map(g => ({week:g.week, g})), ...sc.bye.map(w => ({week:w, bye:true}))].sort((a, b) => a.week - b.week);
  const next = sc.games.find(g => !g.done);
  return `<div class="table-wrap"><table class="sched">
    <thead><tr><th class="n">Wk</th><th class="l">Date</th><th class="l">Opponent</th><th class="l"><span class="full">Result / Time</span><span class="short">Result</span></th><th class="hide-sm l">TV</th></tr></thead>
    <tbody>${rows.map(r => {
      if (r.bye) return `<tr class="bye"><td class="n">${r.week}</td><td class="l" colspan="4">Bye week</td></tr>`;
      const g = r.g;
      const res = g.done ? `<b class="res ${g.result}">${g.result}</b> ${g.us}-${g.them}` : `${esc(fmtTime(g.date))}<span class="full"> ET</span>`;
      return `<tr class="${g === next ? "next" : ""}${g.done ? " done" : ""}"><td class="n">${r.week}</td><td class="l"><span class="full">${esc(fmtDay(g.date))}</span><span class="short">${esc(fmtDay(g.date).replace(/^\w+, /, ""))}</span></td>
        <td class="l"><span class="at">${g.home ? "vs" : "@"}</span> <a href="/team/${slug(g.opp)}" data-link><span class="full">${esc(teamName(g.opp))}</span><span class="short">${esc(nick(g.opp))}</span></a>${g === next ? ` <span class="next-tag">Next</span>` : ""}</td>
        <td class="l">${res}</td><td class="hide-sm l">${esc(g.network)}</td></tr>`;
    }).join("")}</tbody>
  </table></div>`;
}

// ---- This Week page (/week, /week/7) ----
function leagueGames() {
  const games = [];
  for (const [abbr, sc] of Object.entries(SCHEDULES?.teams || {})) {
    for (const g of sc.games) {
      if (!g.home) continue;                       // each game appears once, from the home team's side
      games.push({week:g.week, date:g.date, home:abbr, away:g.opp, network:g.network, done:g.done,
                  hs:g.us, as:g.them});
    }
  }
  return games;
}
function currentWeek(games) {
  const open = games.filter(g => !g.done).map(g => g.week);
  return open.length ? Math.min(...open) : Math.max(...games.map(g => g.week));
}
// Recap for a finished game (data/recaps.json, built by pipeline/fetch_recaps.py from scoreboard numbers).
const recapFor = g => g.done ? RECAPS?.games?.[`${g.week}-${g.away}-${g.home}`] || null : null;
function recapBlock(g) {
  const r = recapFor(g);
  if (!r) return "";
  const lead = (r.leaders || []).map(l => {
    const bits = ["passing", "rushing", "receiving"].filter(k => l[k]).map(k => `${k[0].toUpperCase() + k.slice(1)}: ${esc(l[k])}`);
    return bits.length ? `<li><b>${esc(l.team)}</b> ${bits.join(" · ")}</li>` : "";
  }).join("");
  const url = safeUrl(r.url);
  return `<div class="recap"><p class="pv-lab">Recap</p><p class="pv-txt">${esc(r.text)}</p>${lead ? `<ul class="recap-lead">${lead}</ul>` : ""}${url ? `<p class="recap-src"><a href="${esc(url)}" target="_blank" rel="noopener nofollow">Box score and full recap on ESPN ↗</a></p>` : ""}</div>`;
}
function gameCard(g, withRecap = false) {
  const rec = a => STANDINGS?.teams?.[a] ? `<span class="g-rec">${recStr(STANDINGS.teams[a])}</span>` : "";
  const row = (a, score, win) => `<a class="g-team${win ? " win" : ""}" href="/team/${slug(a)}" data-link style="${colorVars(a)}">
      ${badge(a)}<span class="g-name">${esc(teamName(a))}</span>${rec(a)}<b class="g-score">${g.done ? score : ""}</b></a>`;
  const hw = g.done && g.hs > g.as, aw = g.done && g.as > g.hs;
  return `<article class="game${g.done ? " final" : ""}">
    ${row(g.away, g.as, aw)}${row(g.home, g.hs, hw)}
    <div class="g-foot">${g.done ? "Final" : esc(fmtTime(g.date)) + " ET"}${g.network ? `<span>${esc(g.network)}</span>` : ""}</div>
    ${withRecap ? recapBlock(g) : ""}
  </article>`;
}
// ---- Game day strip on the home page: today's games (ET) from data/schedules.json ----
const etDate = d => d.toLocaleDateString("en-CA", {timeZone: "America/New_York"});
function gameDayStrip() {
  const today = etDate(new Date());
  const list = leagueGames().filter(g => etDate(new Date(g.date)) === today).sort((a, b) => a.date.localeCompare(b.date));
  if (!list.length) return "";
  const wk = list[0].week;
  return `<section class="gameday" aria-labelledby="gd-h"><div class="wrap">
    <div class="gd-head"><h2 class="eyebrow" id="gd-h">Game day · Week ${wk}</h2><span class="gd-note">${list.length} game${list.length > 1 ? "s" : ""} today · times ET</span><a class="see-all" href="/gameday/${today}" data-link>Game day previews →</a><a class="see-all" href="/week/${wk}" data-link>All Week ${wk} games →</a></div>
    <div class="gd-row">${list.map(gameCard).join("")}</div>
  </div></section>`;
}
function renderWeek(n) {
  const games = leagueGames();
  if (!games.length) return renderNotFound();
  const weeks = [...new Set(games.map(g => g.week))].sort((a, b) => a - b);
  const wk = weeks.includes(n) ? n : currentWeek(games);
  document.title = `NFL Week ${wk} Schedule, Games & Scores | League In 5`;
  const slate = games.filter(g => g.week === wk).sort((a, b) => a.date.localeCompare(b.date));
  const days = [];
  for (const g of slate) {
    const d = fmtDay(g.date);
    (days.find(x => x.d === d) || (days.push({d, list:[]}), days[days.length - 1])).list.push(g);
  }
  const playing = new Set(slate.flatMap(g => [g.home, g.away]));
  const bye = allTeams().map(t => t.abbr).filter(a => !playing.has(a));
  const prev = weeks.includes(wk - 1), next = weeks.includes(wk + 1);
  app.innerHTML = `
  <section class="team-hero week-hero" style="--c1:#0c0e11;--c2:#15181d">
    <div class="wrap">
      <a class="back" href="/" data-link>← All 32 teams</a>
      <div class="crumb">${esc(DATA.week === `Week ${wk}` ? "This week" : "NFL schedule")}</div>
      <h1>Week ${wk}</h1>
      <div class="sub"><span class="pill">${slate.length} games</span>${bye.length ? `<span>${bye.length} teams on bye</span>` : ""}</div>
    </div>
  </section>
  <div class="wrap">
    <div class="week-nav">
      ${prev ? `<a class="btn btn-sm" href="/week/${wk - 1}" data-link>← Week ${wk - 1}</a>` : "<span></span>"}
      ${next ? `<a class="btn btn-sm" href="/week/${wk + 1}" data-link>Week ${wk + 1} →</a>` : "<span></span>"}
    </div>
    ${days.map(x => `<h2 class="day-h">${esc(x.d)}${x.list.some(g => !g.done) ? ` <a class="see-all day-prev" href="/gameday/${gdKey(x.list[0])}" data-link>Previews →</a>` : ""}</h2><div class="games">${x.list.map(g => gameCard(g, true)).join("")}</div>`).join("")}
    ${bye.length ? `<h2 class="day-h">On bye</h2><div class="picker-row bye-row">${bye.map(a => `<a class="chip chip-dark" href="/team/${slug(a)}" data-link>${badge(a)}${esc(nick(a))}</a>`).join("")}</div>` : ""}
    ${updatedNote()}${sampleNote()}
  </div>`;
  afterRender();
}

// ---- Game Day page (/gameday, /gameday/2026-12-13): one page per day of games, with a short preview of each ----
const gdKey = g => etDate(new Date(g.date));
const gdLabel = (key, long = true) => new Date(key + "T12:00:00").toLocaleDateString("en-US", {weekday: long ? "long" : "short", month: long ? "long" : "short", day: "numeric"});
function teamStory(abbr, cat) {
  const t = DATA?.divisions?.flatMap(d => d.teams).find(x => x.abbr === abbr);
  return t?.stories?.find(s => s.cat === cat) || null;
}
// A team's What's Next story covers its next unplayed game, so it only belongs on that game's preview.
function isNextGame(abbr, g) {
  const next = (SCHEDULES?.teams?.[abbr]?.games || []).find(x => !x.done);
  return !!next && next.week === g.week && next.date === g.date;
}
function previewSide(abbr, g) {
  const rec = STANDINGS?.teams?.[abbr] ? `<span class="g-rec">${recStr(STANDINGS.teams[abbr])}</span>` : "";
  let body = "";
  if (!g.done && isNextGame(abbr, g)) {
    const inj = teamStory(abbr, "Injury Report"), nx = teamStory(abbr, "What's Next");
    const link = (s, txt) => safeUrl(s.source?.url) ? `<a href="${esc(safeUrl(s.source.url))}" target="_blank" rel="noopener nofollow">${esc(txt)} ↗</a>` : esc(txt);
    if (inj) body += `<p class="pv-lab">Injuries</p><p class="pv-txt">${link(inj, inj.text)}</p>`;
    if (nx) body += `<p class="pv-lab">What to watch</p><p class="pv-txt">${esc(nx.summary)}</p>`;
  }
  return `<div class="pv-side" style="${colorVars(abbr)}"><a class="pv-team" href="/team/${slug(abbr)}" data-link>${badge(abbr)}<span class="g-name">${esc(teamName(abbr))}</span>${rec}</a>${body}</div>`;
}
function previewCard(g) {
  const score = g.done ? `<b class="pv-score">${g.as}-${g.hs} Final</b>` : "";
  return `<article class="game pv-game${g.done ? " final" : ""}" data-home="${esc(g.home)}" data-away="${esc(g.away)}">
    <div class="pv-top"><span class="pv-live" hidden></span><span class="pv-time">${g.done ? "Final" : esc(fmtTime(g.date)) + " ET"}</span>${g.network ? `<span>${esc(g.network)}</span>` : ""}${score}</div>
    <div class="pv-sides">${previewSide(g.away, g)}${previewSide(g.home, g)}</div>
    ${recapBlock(g)}
  </article>`;
}

// Live scores: while a game day page for today is open, ask /api/live (a Cloudflare Pages Function that
// caches ESPN's scoreboard for ~20 seconds) and show score + clock on each card. Silent if anything fails.
let LIVE_TIMER = null;
function stopLive() { if (LIVE_TIMER) { clearInterval(LIVE_TIMER); LIVE_TIMER = null; } }
function applyLive(games) {
  for (const card of app.querySelectorAll(".pv-game[data-home]")) {
    const g = games.find(x => x.home === card.dataset.home && x.away === card.dataset.away);
    const el = card.querySelector(".pv-live");
    if (!g || !el || g.state === "pre") continue;
    const score = `${esc(g.away)} ${g.as ?? 0}, ${esc(g.home)} ${g.hs ?? 0}`;
    const live = g.state === "in";
    el.hidden = false;
    el.className = "pv-live" + (live ? " on" : "");
    el.innerHTML = `${live ? `<i class="pv-dot" aria-hidden="true"></i>Live · ${esc(g.detail || "")} · ` : "Final · "}<b>${score}</b>`;
    card.classList.toggle("final", !live);
  }
}
async function pollLive() {
  if (document.hidden) return;
  try {
    const r = await fetch("/api/live", {cache: "no-store"});
    if (!r.ok) return;
    const data = await r.json();
    if (data && Array.isArray(data.games)) applyLive(data.games);
  } catch (e) { /* scores are a bonus; keep the page as it is */ }
}
function startLive(key) {
  stopLive();
  if (/jsdom/i.test(navigator.userAgent || "") || key !== etDate(new Date())) return;
  pollLive();
  LIVE_TIMER = setInterval(pollLive, 45000);
}
function renderGameDay(key) {
  const games = leagueGames();
  if (!games.length) return renderNotFound();
  const keys = [...new Set(games.map(gdKey))].sort();
  const today = etDate(new Date());
  if (!keys.includes(key)) key = keys.find(k => k >= today) || keys[keys.length - 1];
  const slate = games.filter(g => gdKey(g) === key).sort((a, b) => a.date.localeCompare(b.date) || a.home.localeCompare(b.home));
  const wk = slate[0].week;
  const i = keys.indexOf(key), prev = keys[i - 1], next = keys[i + 1];
  document.title = `NFL Game Day Preview: ${gdLabel(key)} (Week ${wk}) | League In 5`;
  const slots = [];
  for (const g of slate) {
    const t = fmtTime(g.date);
    (slots.find(x => x.t === t) || (slots.push({t, list: []}), slots[slots.length - 1])).list.push(g);
  }
  app.innerHTML = `
  <section class="team-hero week-hero" style="--c1:#0c0e11;--c2:#15181d">
    <div class="wrap">
      <a class="back" href="/" data-link>← All 32 teams</a>
      <div class="crumb">${key === today ? "Today" : "Game day preview"} · Week ${wk}</div>
      <h1>${esc(gdLabel(key))}</h1>
      <div class="sub"><span class="pill">${slate.length} game${slate.length > 1 ? "s" : ""}</span><span>Times ET</span></div>
    </div>
  </section>
  <div class="wrap">
    <div class="week-nav">
      ${prev ? `<a class="btn btn-sm" href="/gameday/${prev}" data-link>← ${esc(gdLabel(prev, false))}</a>` : "<span></span>"}
      <a class="btn btn-sm" href="/week/${wk}" data-link>All Week ${wk}</a>
      ${next ? `<a class="btn btn-sm" href="/gameday/${next}" data-link>${esc(gdLabel(next, false))} →</a>` : "<span></span>"}
    </div>
    ${slots.map(x => `<h2 class="day-h">${esc(x.t)} ET</h2><div class="games previews${x.list.length <= 2 ? " wide" : ""}">${x.list.map(previewCard).join("")}</div>`).join("")}
    <p class="data-note">Injury and watch notes come from the latest League In 5 edition and link to their sources.</p>
    ${updatedNote()}${sampleNote()}
  </div>`;
  afterRender();
  startLive(key);
}

function renderHome() {
  document.title = "League In 5 | 32 Teams. 5 Stories. One League.";
  const teams = allTeams();
  const top = DATA.top || [];
  const confs = [...new Set(DATA.divisions.map(d => d.conf))];

  app.innerHTML = `
  ${breakingStrip()}
  ${SCHEDULES ? gameDayStrip() : ""}
  <section class="hero">
    <div class="wrap hero-inner">
      <div class="edition"><span class="dot"></span>${esc(editionLabel() || "Today's edition")}</div>
      <h1>32 Teams. 5 Stories.<br><span>One League.</span></h1>
      <p class="lede">${esc(DATA.intro || "Every NFL team, five stories each, every morning.")}</p>
      <form class="signup hero-signup" id="join" novalidate>
        <p class="signup-lead">Get the weekly email, every Wednesday. Pick your team and we'll put it first.</p>
        <div class="signup-row">
          <input type="email" name="email_address" placeholder="Your email address" aria-label="Email address" autocomplete="email" required>
          <select name="team" class="team-select" aria-label="Your favorite team">${teamOptions()}</select>
          <button class="btn" type="submit">Get the weekly email</button>
        </div>
        <p class="signup-msg" role="status" aria-live="polite"></p>
      </form>
      <div class="hero-actions">
        <a class="btn btn-ghost" href="#top5">Read today's top stories</a>
        ${SCHEDULES ? `<a class="btn btn-ghost" href="/week" data-link>This week's games</a>` : ""}
      </div>
      <div class="picker">
        <div class="picker-label">Jump to your team</div>
        <div class="picker-row">
          ${teams.map(t => `<a class="chip" href="/team/${slug(t.abbr)}" data-link>${badge(t.abbr)}${esc(title(t.name).split(" ").slice(-1)[0])}</a>`).join("")}
        </div>
      </div>
    </div>
  </section>

  ${myTeamBand()}
  ${top.length ? `
  <section class="block" id="top5">
    <div class="wrap">
      <div class="sec-head"><div><p class="eyebrow">Today's top stories</p><h2>What everyone's talking about</h2></div></div>
      <div class="top-grid">
        ${top.map((s,i) => `<article class="top-card${i===0?" lead":""}">
          <span class="tag">${esc(s.label)}</span>
          ${topHead(DATA.date, s)}
          ${s.dek ? `<p>${esc(s.dek)}</p>` : ""}
          ${sourceLink(s.source)}
          ${DATA.date ? shareBar(storyUrl(DATA.date, s.label), s.headline) : ""}
        </article>`).join("")}
      </div>
    </div>
  </section>` : ""}

  <section class="block" id="league"><div class="wrap">
    <div class="sec-head"><div><p class="eyebrow">Across the league</p><h2>Every team, one topic</h2></div></div>
    ${hubStrip()}
  </div></section>

  ${confs.map(conf => `
    <div class="wrap" id="${/american/i.test(conf) ? "afc" : "nfc"}"><h2 class="conf-title">${esc(title(conf))}</h2></div>
    ${STANDINGS ? `<section class="block"><div class="wrap">
      <div class="sec-head"><div><p class="eyebrow">Playoff picture</p><h2>${/american/i.test(conf) ? "AFC" : "NFC"} standings</h2></div></div>
      ${standingsTable(DATA.divisions.filter(d => d.conf === conf).flatMap(d => d.teams.map(t => t.abbr)), {seeds:true, cut:7})}
      ${updatedNote()}${sampleNote()}
    </div></section>` : ""}
    ${DATA.divisions.filter(d => d.conf === conf).map(d => `
    <section class="block">
      <div class="wrap">
        <div class="sec-head"><div><p class="eyebrow">${d.teams.reduce((n,t)=>n+t.stories.length,0)} stories</p><h2>${esc(d.name)}</h2></div></div>
        <div class="row">${d.teams.map(teamCard).join("")}</div>
        ${STANDINGS ? `<h3 class="sub-h">${esc(d.name)} standings</h3>${standingsTable(d.teams.map(t => t.abbr))}` : ""}
      </div>
    </section>`).join("")}
  `).join("")}`;

  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  else afterRender();
}

function renderTeam(abbr) {
  const t = allTeams().find(x => slug(x.abbr) === abbr);
  if (!t) return renderNotFound();
  document.title = `${title(t.name)} News Today: 5 Stories | League In 5`;
  const rivals = DATA.divisions.find(d => d.name === t.division).teams.filter(x => x.abbr !== t.abbr);

  app.innerHTML = `
  ${breakingStrip(t.abbr)}
  <section class="team-hero team-accent" style="${accentVars(t.abbr)}">
    <div class="wrap">
      <a class="back" href="/" data-link>← All 32 teams</a>
      <div class="crumb">${esc(t.division)} · ${esc(editionLabel())}</div>
      <div class="hero-id">${badge(t.abbr, "badge-xl")}<h1>${esc(title(t.name))}</h1></div>
      <div class="sub">${t.record ? `<span class="pill">${esc(t.record)}</span>` : ""}<span>Today's 5 stories</span>${setTeamBtn(t.abbr)}<a class="rss" href="/feeds/${slug(t.abbr)}.xml">RSS</a></div>
      ${shareBar(`/team/${slug(t.abbr)}`, `${title(t.name)}: today's 5 stories`)}
    </div>
  </section>
  <div class="wrap team-accent" style="${accentVars(t.abbr)}">
    <div class="stories">
      ${t.stories.map((s,i) => `<article class="story">
        <div class="num">${i+1}</div>
        <div class="body"><span class="tag">${esc(s.cat)}</span><h2>${esc(s.text)}</h2>${s.summary ? `<p class="summary">${esc(s.summary)}</p>` : ""}${sourceLink(s.source)}</div>
      </article>`).join("")}
    </div>
  </div>
  ${SCHEDULES?.teams?.[t.abbr] ? `<section class="block"><div class="wrap">
    <div class="sec-head"><div><p class="eyebrow">2026 season</p><h2>${esc(title(t.name))} schedule</h2></div></div>
    ${scheduleTable(t.abbr)}${updatedNote()}${sampleNote()}
  </div></section>` : ""}
  ${STANDINGS ? `<section class="block"><div class="wrap">
    <div class="sec-head"><div><p class="eyebrow">Standings</p><h2>${esc(t.division)}</h2></div></div>
    ${standingsTable([t.abbr, ...rivals.map(x => x.abbr)], {highlight:t.abbr})}
  </div></section>` : ""}
  ${teamDraftBlock(t.abbr)}
  <section class="block">
    <div class="wrap">
      <div class="sec-head"><div><p class="eyebrow">Around the division</p><h2>More from the ${esc(t.division)}</h2></div><a class="see-all" href="/" data-link>All teams →</a></div>
      <div class="row">${rivals.map(teamCard).join("")}</div>
    </div>
  </section>`;
  if (location.hash === "#draft" && document.getElementById("draft")) document.getElementById("draft").scrollIntoView();
  else afterRender();
}


// ---- "Your team" band on the home page, and the team picker ----
function myTeamBand() {
  const a = savedTeam();
  const t = allTeams().find(x => x.abbr === a);
  if (!t) return "";
  const next = SCHEDULES?.teams?.[a]?.games.find(g => !g.done);
  return `<section class="block my-team" style="${colorVars(a)}"><div class="wrap">
    <div class="sec-head"><div><p class="eyebrow">Your team${t.record ? " · " + esc(t.record) : ""}</p><h2>${esc(title(t.name))}</h2>
      ${next ? `<p class="my-next">Next: ${next.home ? "vs" : "@"} ${esc(teamName(next.opp))}, ${esc(fmtDay(next.date))}, ${esc(fmtTime(next.date))} ET${next.network ? " on " + esc(next.network) : ""}</p>` : ""}</div>
      <div class="my-actions"><a class="see-all" href="/team/${slug(a)}" data-link>Team page →</a><button type="button" class="linklike" data-clear-team>Change team</button></div></div>
    <div class="stories">${t.stories.map((s, i) => `<article class="story"><div class="num">${i + 1}</div>
      <div class="body"><span class="tag">${esc(s.cat)}</span><h2>${esc(s.text)}</h2>${s.summary ? `<p class="summary">${esc(s.summary)}</p>` : ""}${sourceLink(s.source)}</div></article>`).join("")}</div>
  </div></section>`;
}
const setTeamBtn = abbr => savedTeam() === abbr
  ? `<button type="button" class="btn btn-sm btn-ghost" data-clear-team>✓ Your team</button>`
  : `<button type="button" class="btn btn-sm btn-ghost" data-set-team="${esc(abbr)}">Make this my team</button>`;

// ---- league-wide hubs: one story category across all 32 teams (/league/injury-report) ----
const HUBS = {
  "biggest-story":    {cat: "Biggest Story",    h1: "Biggest story for every team",   blurb: "The most important thing happening with each of the 32 teams right now."},
  "injury-report":    {cat: "Injury Report",    h1: "NFL injury report, every team",  blurb: "Injury designations, practice participation and returns for all 32 teams."},
  "player-spotlight": {cat: "Player Spotlight", h1: "Player spotlight, every team",   blurb: "One player to know on each of the 32 teams, with the numbers."},
  "stat-of-the-day":  {cat: "Stat of the Day",  h1: "Stat of the day, every team",    blurb: "The number that explains each team's week."},
  "whats-next":       {cat: "What's Next",      h1: "What's next for every team",     blurb: "The next game for each team: opponent, day, time and what to watch."}
};
const hubStrip = () => `<div class="picker-row bye-row">${Object.entries(HUBS).map(([k, h]) => `<a class="chip chip-dark" href="/league/${k}" data-link>${esc(h.cat)}</a>`).join("")}</div>`;
function renderHub(sl) {
  const hub = HUBS[sl];
  if (!hub) return renderNotFound();
  document.title = `${hub.h1} | League In 5`;
  const confOf = d => /american/i.test(d.conf) ? "afc" : "nfc";
  app.innerHTML = `
  <section class="team-hero week-hero" style="--c1:#0c0e11;--c2:#15181d">
    <div class="wrap">
      <a class="back" href="/" data-link>← All 32 teams</a>
      <div class="crumb">${esc(editionLabel())}</div>
      <h1>${esc(hub.h1)}</h1>
      <div class="sub"><span>${esc(hub.blurb)}</span></div>
    </div>
  </section>
  <div class="wrap hub">
    <div class="hub-filters" role="group" aria-label="Filter by conference">
      <button type="button" class="chip chip-dark on" data-hub-filter="all">All 32</button>
      <button type="button" class="chip chip-dark" data-hub-filter="afc">AFC</button>
      <button type="button" class="chip chip-dark" data-hub-filter="nfc">NFC</button>
    </div>
    ${hubStrip()}
    ${DATA.divisions.map(d => `<section data-conf="${confOf(d)}"><h2 class="day-h">${esc(d.name)}</h2><div class="hub-grid">
      ${d.teams.map(t => { const s = t.stories.find(x => x.cat === hub.cat); if (!s) return "";
        return `<article class="hub-card" style="${colorVars(t.abbr)}"><a class="hub-team" href="/team/${slug(t.abbr)}" data-link>${badge(t.abbr)}${esc(title(t.name))}${t.record ? `<span class="pill">${esc(t.record)}</span>` : ""}</a>
          <h3>${esc(s.text)}</h3>${s.summary ? `<p>${esc(s.summary)}</p>` : ""}${sourceLink(s.source)}</article>`; }).join("")}
    </div></section>`).join("")}
  </div>`;
  afterRender();
}

// ---- playoff bracket (seeds come from data/standings.json) ----
function confSeeds(conf) {
  const abbrs = DATA.divisions.filter(d => d.conf === conf).flatMap(d => d.teams.map(t => t.abbr));
  const rows = abbrs.filter(a => STANDINGS.teams[a]).map(a => [a, STANDINGS.teams[a]]);
  if (rows.length && rows.every(r => r[1].seed)) rows.sort((a, b) => a[1].seed - b[1].seed); else rows.sort(byRank);
  return rows.slice(0, 7).map(r => r[0]);
}
function bracketSlot(abbr, seed) {
  if (!abbr) return `<div class="b-slot tbd"><span class="b-seed">${seed || ""}</span><span class="b-name">${seed ? "Seed " + seed : "TBD"}</span></div>`;
  return `<a class="b-slot" href="/team/${slug(abbr)}" data-link style="${colorVars(abbr)}"><span class="b-seed">${seed || ""}</span>${badge(abbr)}<span class="b-name">${esc(nick(abbr))}</span><span class="b-rec">${esc(recStr(STANDINGS.teams[abbr]))}</span></a>`;
}
const bracketMatch = (a, sa, b, sb, label) => `<div class="b-match">${label ? `<span class="b-label">${esc(label)}</span>` : ""}${bracketSlot(a, sa)}${bracketSlot(b, sb)}</div>`;
function confBracket(conf, name) {
  const s = confSeeds(conf);
  const at = n => s[n - 1] || "";
  return `<section class="b-conf"><h2 class="day-h">${name}</h2>
    <div class="b-rounds">
      <div class="b-round"><h3 class="sub-h">Wild Card</h3>
        ${bracketMatch(at(2), 2, at(7), 7)}${bracketMatch(at(3), 3, at(6), 6)}${bracketMatch(at(4), 4, at(5), 5)}
        <p class="b-bye">First-round bye: ${at(1) ? `<a href="/team/${slug(at(1))}" data-link>${esc(teamName(at(1)))}</a> (seed 1)` : "seed 1"}</p></div>
      <div class="b-round"><h3 class="sub-h">Divisional</h3>
        ${bracketMatch(at(1), 1, "", "", "Seed 1 vs lowest remaining")}${bracketMatch("", "", "", "", "Other two winners")}</div>
      <div class="b-round"><h3 class="sub-h">${name} Championship</h3>
        ${bracketMatch("", "", "", "")}</div>
    </div></section>`;
}
function renderPlayoffs() {
  document.title = "NFL Playoff Bracket 2026: Seeds & Matchups | League In 5";
  if (!STANDINGS) return renderNotFound();
  app.innerHTML = `
  <section class="team-hero week-hero" style="--c1:#0c0e11;--c2:#15181d">
    <div class="wrap">
      <a class="back" href="/" data-link>← All 32 teams</a>
      <div class="crumb">${esc(DATA.week || "NFL")}</div>
      <h1>Playoff Bracket</h1>
      <div class="sub"><span class="pill">If the season ended today</span><span>Seven teams per conference</span></div>
    </div>
  </section>
  <div class="wrap bracket">
    ${confBracket("American Football Conference", "AFC")}
    ${confBracket("National Football Conference", "NFC")}
    <section class="b-conf"><h2 class="day-h">Super Bowl</h2><div class="b-match b-final"><span class="b-label">AFC champion vs NFC champion</span>${bracketSlot("", "")}${bracketSlot("", "")}</div></section>
    <p class="note">Seeds update with the standings. Seeds 1 to 4 are division leaders; 5 to 7 are wild cards. The 1 seed gets a bye, and the divisional round re-seeds so the 1 seed plays the lowest remaining seed.</p>
    ${updatedNote()}
  </div>`;
  afterRender();
}

// ---- NFL draft: order (/draft), each team's picks (team pages) and the mock draft simulator (/mock-draft) ----
// The order is worked out here from data/standings.json and data/schedules.json, so it moves with every data refresh.
// data/draft.json holds what the standings can't tell us: traded picks, team needs and the prospect board.
let DRAFT = null;
const DRAFT_HERO = `style="--c1:#0c0e11;--c2:#15181d"`;
const seasonDone = () => Object.values(SCHEDULES?.teams || {}).every(sc => sc.games.every(g => g.done));

// Strength of schedule: combined record of all of a team's regular-season opponents. Lower picks first in a tie.
function draftSos(abbr) {
  let w = 0, n = 0;
  for (const g of SCHEDULES?.teams?.[abbr]?.games || []) {
    const s = STANDINGS.teams[g.opp];
    if (s) { w += s.w + s.t / 2; n += s.w + s.l + s.t; }
  }
  return n ? w / n : 0;
}
// Where each playoff team would go out if the better record won every game (higher seed breaks a tie).
// 1 = wild card, 2 = divisional, 3 = conference championship, 4 = lost Super Bowl, 5 = won it.
function projectedExits() {
  const T = STANDINGS.teams, exit = {}, champs = [];
  const win = (a, b) => (pctOf(T[a]) - pctOf(T[b]) || T[b].seed - T[a].seed) >= 0 ? [a, b] : [b, a];
  for (const conf of [...new Set(DATA.divisions.map(d => d.conf))]) {
    const s = confSeeds(conf);
    const play = (a, b, stage) => { const [w, l] = win(a, b); exit[l] = stage; return w; };
    const left = [s[0], play(s[1], s[6], 1), play(s[2], s[5], 1), play(s[3], s[4], 1)].sort((a, b) => T[a].seed - T[b].seed);
    champs.push(play(play(left[0], left[3], 2), play(left[1], left[2], 2), 3));
  }
  const [a, b] = champs.sort((x, y) => pctOf(T[x]) - pctOf(T[y]) || draftSos(x) - draftSos(y));
  exit[a] = 4; exit[b] = 5;
  return exit;
}
// Original owners in pick order for one round. Teams tied on record (and playoff exit) rotate from round to round.
// If data/draft.json has a full 32-team "order" (the official one), that is used for round 1 as is.
function draftSlots(round) {
  const T = STANDINGS.teams, exit = projectedExits();
  const set = DRAFT.order?.length === 32 ? DRAFT.order : null;
  const sos = Object.fromEntries(Object.keys(T).map(a => [a, draftSos(a)]));
  const list = set || Object.keys(T).sort((a, b) =>
    (exit[a] || 0) - (exit[b] || 0) || pctOf(T[a]) - pctOf(T[b]) || sos[a] - sos[b]);
  const groups = [];
  for (const a of list) {
    const k = `${exit[a] || 0}|${pctOf(T[a]).toFixed(5)}`, g = groups[groups.length - 1];
    if (g && g.k === k) g.t.push(a); else groups.push({k, t: [a]});
  }
  return groups.flatMap(({t}) => { const r = (round - 1) % t.length; return [...t.slice(r), ...t.slice(0, r)]; });
}
// Every pick in rounds 1 to 7. "overall" is only filled for rounds 1 to 3: the league adds compensatory picks after that.
function draftPicks() {
  const out = [];
  for (let r = 1; r <= 7; r++) draftSlots(r).forEach((from, i) => {
    out.push({round: r, pick: i + 1, overall: r <= 3 ? (r - 1) * 32 + i + 1 : 0, from, team: DRAFT.trades?.[r]?.[from] || from});
  });
  return out;
}
const draftReady = () => !!(DRAFT?.board && STANDINGS && SCHEDULES?.teams);
const draftVia = p => p.from !== p.team ? `<span class="d-via">from ${esc(nick(p.from))}</span>` : "";
const draftStatus = () => DRAFT.order?.length === 32 ? "Official order" : seasonDone() ? "Picks 1 to 18 set, playoffs decide the rest" : "If the season ended today";

function draftNote() {
  return `<p class="data-note">Non-playoff teams pick first, worst record to best, with the easier schedule breaking ties. Playoff teams pick by how far they get. Until those games are played, we project the team with the better record to win. Compensatory picks come out in the spring and are not listed. Traded picks checked ${esc(fmtEdition(DRAFT.updated).replace(/^\w+, /, ""))}.</p>${updatedNote()}`;
}
function teamDraftBlock(abbr) {
  if (!draftReady()) return "";
  const mine = draftPicks().filter(p => p.team === abbr);
  const gone = draftPicks().filter(p => p.from === abbr && p.team !== abbr);
  const first = mine.find(p => p.round === 1);
  return `<section class="block" id="draft"><div class="wrap">
    <div class="sec-head"><div><p class="eyebrow">${DRAFT.draftYear} NFL Draft · ${esc(draftStatus())}</p><h2>${esc(nick(abbr))} draft picks</h2></div><a class="see-all" href="/draft" data-link>Full draft order →</a></div>
    <div class="d-picks">${mine.map(p => `<div class="d-pick${p === first ? " top" : ""}"><small>Round ${p.round}</small><b>${p.overall ? "No. " + p.overall : "Pick " + p.pick}</b>${draftVia(p) || `<span class="d-via">own pick</span>`}</div>`).join("")}</div>
    ${gone.length ? `<p class="d-gone"><b>Traded away:</b> ${gone.map(p => `Round ${p.round} to the ${esc(nick(p.team))}`).join(", ")}</p>` : ""}
    <p class="d-gone"><b>Biggest needs:</b> ${(DRAFT.needs[abbr] || []).slice(0, 5).map(esc).join(", ")}</p>
    <p class="d-cta"><a class="btn" href="/mock-draft?team=${slug(abbr)}" data-link>Draft for the ${esc(nick(abbr))}</a></p>
  </div></section>`;
}
function renderDraft() {
  if (!draftReady()) return renderNotFound();
  document.title = `${DRAFT.draftYear} NFL Draft Order: Every Team's Picks | League In 5`;
  const picks = draftPicks(), T = STANDINGS.teams;
  app.innerHTML = `
  <section class="team-hero week-hero" ${DRAFT_HERO}>
    <div class="wrap">
      <a class="back" href="/" data-link>← All 32 teams</a>
      <div class="crumb">${DRAFT.draftYear} NFL Draft · ${esc(DRAFT.dates)}</div>
      <h1>Draft Order</h1>
      <div class="sub"><span class="pill">${esc(draftStatus())}</span><a class="btn btn-sm" href="/mock-draft" data-link>Run a mock draft</a></div>
      ${shareBar("/draft", `${DRAFT.draftYear} NFL Draft order: every team's picks`)}
    </div>
  </section>
  <div class="wrap draft-page">
    <h2 class="day-h">Round 1</h2>
    <div class="table-wrap"><table class="stand d-table"><thead><tr><th class="n">#</th><th class="l">Team</th><th>Record</th><th class="hide-sm">Sched. strength</th><th class="l hide-sm">Needs</th></tr></thead>
    <tbody>${picks.filter(p => p.round === 1).map(p => `<tr class="${p.pick === 19 ? "cut" : ""}" style="${colorVars(p.team)}"><td class="n">${p.pick}</td>
      <td class="l"><a href="/team/${slug(p.team)}" data-link>${badge(p.team)}<span><span class="d-full">${esc(teamName(p.team))}</span><span class="d-nick">${esc(nick(p.team))}</span>${draftVia(p)}</span></a></td>
      <td>${recStr(T[p.from])}</td><td class="hide-sm">${draftSos(p.from).toFixed(3).replace(/^0/, "")}</td><td class="l hide-sm">${(DRAFT.needs[p.team] || []).slice(0, 3).map(esc).join(", ")}</td></tr>`).join("")}</tbody></table></div>
    <p class="data-note">Record and schedule strength belong to the team that earned the pick. The dashed line marks where playoff teams start.</p>
    <h2 class="day-h">Every team's picks</h2>
    <p class="d-lede">All seven rounds, trades included. Rounds 4 to 7 show the spot within the round.</p>
    ${DATA.divisions.map(d => `<h3 class="sub-h">${esc(d.name)}</h3><div class="d-teams">${d.teams.map(t => {
      const mine = picks.filter(p => p.team === t.abbr);
      return `<article class="d-team" style="${colorVars(t.abbr)}"><a class="hub-team" href="/team/${slug(t.abbr)}#draft" data-link>${badge(t.abbr)}${esc(title(t.name))}<span class="d-count">${mine.length} picks</span></a>
        <ul>${mine.map(p => `<li><span>Rd ${p.round}</span><b>${p.overall ? "No. " + p.overall : "Pick " + p.pick}</b>${draftVia(p)}</li>`).join("")}</ul></article>`;
    }).join("")}</div>`).join("")}
    ${draftNote()}
  </div>`;
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView(); else afterRender();
}

// ---- Mock draft simulator ----
let MOCK = null, MOCK_TIMER = null;
const POSITIONS = ["QB", "RB", "WR", "TE", "OT", "IOL", "EDGE", "DL", "LB", "CB", "S"];
function stopMock() { if (MOCK_TIMER) { clearTimeout(MOCK_TIMER); MOCK_TIMER = null; } }
const mockTeamPicks = (team, rounds) => draftPicks().filter(p => p.round <= rounds && p.team === team);
const openNeeds = team => {
  const got = MOCK.done.filter(d => d.team === team).map(d => d.player.p);
  return (DRAFT.needs[team] || []).filter(n => !got.includes(n));
};
// Computer teams take the player with the lowest score: board rank, pulled up by need, with some randomness.
function cpuChoice(team) {
  const needs = DRAFT.needs[team] || [], got = MOCK.done.filter(d => d.team === team).map(d => d.player.p);
  let best = null, low = Infinity;
  for (const pl of MOCK.left.slice(0, 40)) {
    const i = needs.indexOf(pl.p);
    let s = (pl.r + 2) * (i < 0 ? 1.45 : .7 + i * .07);
    if (pl.p === "QB") s *= i < 0 ? 5 : i === 0 ? .75 : 1.2;
    if (got.includes(pl.p)) s *= pl.p === "QB" ? 50 : 1.7;
    s *= Math.exp((Math.random() + Math.random() - 1) * .4);
    if (s < low) { low = s; best = pl; }
  }
  return best;
}
function mockGrade(d) {
  const room = Math.max(6, d.pick.overall * .35), value = Math.max(-1.5, Math.min(1.2, (d.pick.overall - d.player.r) / room));
  const score = 84 + value * 10 + (d.need === 0 ? 5 : d.need > 0 ? 3 : -5);
  return Math.round(Math.max(55, Math.min(99, score)));
}
const letter = n => n >= 95 ? "A+" : n >= 90 ? "A" : n >= 86 ? "A-" : n >= 82 ? "B+" : n >= 78 ? "B" : n >= 74 ? "B-" : n >= 70 ? "C+" : n >= 65 ? "C" : "D";
function mockTake(player, byUser) {
  const pick = MOCK.picks[MOCK.done.length];
  const d = {pick, team: pick.team, player, byUser, need: (DRAFT.needs[pick.team] || []).indexOf(player.p)};
  d.score = mockGrade(d);
  MOCK.done.push(d);
  MOCK.left = MOCK.left.filter(x => x !== player);
}
const mockOnClock = () => MOCK.picks[MOCK.done.length];
function mockStep() {
  stopMock();
  if (!MOCK) return;
  const p = mockOnClock();
  if (!p) { MOCK.stage = "done"; return drawMock(true); }
  if (p.team === MOCK.team) return drawMock(true);
  MOCK_TIMER = setTimeout(() => { mockTake(cpuChoice(p.team), false); mockStep(); }, MOCK.fast ? 0 : 650);
  if (!MOCK.fast) drawMock(false);
}
function mockSkip() {
  stopMock();
  for (let p = mockOnClock(); p && p.team !== MOCK.team; p = mockOnClock()) mockTake(cpuChoice(p.team), false);
  mockStep();
}
const mockRow = d => `<li class="${d.byUser ? "mine" : ""}" style="${colorVars(d.team)}"><span class="m-no">${d.pick.overall}</span>${badge(d.team)}<span class="m-who"><b>${esc(d.player.n)}</b><small>${esc(d.player.p)} · ${esc(d.player.s)}</small></span></li>`;
const boardRow = (pl, canPick, needs) => `<li><span class="m-no">${pl.r}</span><span class="m-who"><b>${esc(pl.n)}</b><small><i class="m-pos">${esc(pl.p)}</i> ${esc(pl.s)}${needs.includes(pl.p) ? ` <em>Need</em>` : ""}</small></span>${canPick ? `<button type="button" class="m-draft" data-md-pick="${pl.r}" aria-label="Draft ${esc(pl.n)}">Draft</button>` : ""}</li>`;

function mockSetup() {
  const picks = mockTeamPicks(MOCK.team, MOCK.rounds), wide = [1, 2, 3].find(r => mockTeamPicks(MOCK.team, r).length);
  const teams = allTeams().slice().sort((a, b) => title(a.name).localeCompare(title(b.name)));
  return `<div class="m-setup">
    <label for="md-team">Your team</label>
    <select id="md-team" data-md-team>${teams.map(t => `<option value="${t.abbr}"${t.abbr === MOCK.team ? " selected" : ""}>${esc(title(t.name))}</option>`).join("")}</select>
    <p class="m-lab" id="md-r">How many rounds</p>
    <div class="m-seg" role="group" aria-labelledby="md-r">${[1, 2, 3].map(r => `<button type="button" data-md-rounds="${r}" aria-pressed="${r === MOCK.rounds}">${r}</button>`).join("")}</div>
    <p class="m-info" aria-live="polite">${picks.length ? `You pick at ${picks.map(p => "No. " + p.overall).join(", ")}. Needs: ${(DRAFT.needs[MOCK.team] || []).slice(0, 5).join(", ")}.` : `The ${esc(nick(MOCK.team))} traded their first-round pick. Choose ${wide} rounds to get on the clock.`}</p>
    <button type="button" class="btn" data-md-start${picks.length ? "" : " disabled"}>Start the draft</button>
  </div>
  <h2 class="day-h">Top prospects</h2>
  <ol class="m-list m-cols">${MOCK.left.slice(0, 50).map(pl => boardRow(pl, false, [])).join("")}</ol>
  ${mockNote()}`;
}
const mockNote = () => `<p class="data-note">Our board blends public rankings from ${DRAFT.boardSources.map(esc).join(", ")}. Updated ${esc(fmtEdition(DRAFT.updated).replace(/^\w+, /, ""))}. Some of these players could still go back to school. Draft order follows our <a href="/draft" data-link>projected order</a>, trades included.</p>`;
function mockLive() {
  const p = mockOnClock(), you = p.team === MOCK.team, needs = openNeeds(MOCK.team);
  const next = MOCK.picks.slice(MOCK.done.length).find(x => x.team === MOCK.team);
  const list = MOCK.left.filter(pl => MOCK.pos === "ALL" || pl.p === MOCK.pos).slice(0, 30);
  return `<div class="m-clock${you ? " you" : ""}" style="${colorVars(p.team)}" role="status">
      ${badge(p.team, "badge-xl")}<div><small>Round ${p.round} · No. ${p.overall}</small><b>${you ? "You're on the clock" : esc(teamName(p.team))}</b>
      <span>${you ? `Needs: ${needs.slice(0, 5).join(", ") || "all filled"}` : next ? `Your next pick: No. ${next.overall}` : "Your picks are in"}</span></div>
      ${you ? "" : `<button type="button" class="btn btn-sm" data-md-skip>${next ? "Skip to my pick" : "Finish the draft"}</button>`}
    </div>
    <div class="m-grid">
      <section class="m-board"><h2 class="day-h">Best available</h2>
        <div class="m-filters" role="group" aria-label="Filter by position">${["ALL", ...POSITIONS].map(x => `<button type="button" class="chip chip-dark" data-md-pos="${x}" aria-pressed="${MOCK.pos === x}">${x === "ALL" ? "All" : x}</button>`).join("")}</div>
        <ol class="m-list">${list.map(pl => boardRow(pl, you, needs)).join("") || "<li>No players left at this position.</li>"}</ol></section>
      <section class="m-log"><h2 class="day-h">Picks so far</h2>
        <ol class="m-list">${MOCK.done.slice().reverse().map(mockRow).join("") || "<li>The first pick is coming up.</li>"}</ol></section>
    </div>`;
}
function mockResult() {
  const mine = MOCK.done.filter(d => d.byUser), avg = Math.round(mine.reduce((s, d) => s + d.score, 0) / mine.length);
  const rounds = [...new Set(MOCK.picks.map(p => p.round))];
  return `<div class="m-final" style="${colorVars(MOCK.team)}"><div class="m-grade"><small>Your grade</small><b>${letter(avg)}</b></div>
      <div><h2>${esc(teamName(MOCK.team))}</h2><ul>${mine.map(d => `<li><span class="m-no">${d.pick.overall}</span><span class="m-who"><b>${esc(d.player.n)}</b><small>${esc(d.player.p)} · ${esc(d.player.s)} · ranked ${d.player.r}${d.need >= 0 ? " · fills a need" : ""}</small></span><b class="m-let">${letter(d.score)}</b></li>`).join("")}</ul></div></div>
    <div class="m-actions"><button type="button" class="btn" data-md-share><span aria-live="polite">Share my draft</span></button><button type="button" class="btn btn-ghost" data-md-again>Draft again</button></div>
    <p class="data-note">Grades weigh where you took a player against our board rank, plus whether he fills a team need.</p>
    ${rounds.map(r => `<h2 class="day-h">Round ${r}</h2><ol class="m-list m-cols">${MOCK.done.filter(d => d.pick.round === r).map(mockRow).join("")}</ol>`).join("")}
    ${mockNote()}`;
}
function drawMock(toTop) {
  const root = document.getElementById("mock");
  if (!root || !MOCK) return;
  const x = root.querySelector(".m-filters")?.scrollLeft || 0;
  root.innerHTML = MOCK.stage === "setup" ? mockSetup() : MOCK.stage === "done" ? mockResult() : mockLive();
  const f = root.querySelector(".m-filters"); if (f) f.scrollLeft = x;
  if (toTop) root.scrollIntoView({block: "start"});
}
function mockReset(team, rounds) {
  stopMock();
  MOCK = {stage: "setup", team, rounds, pos: "ALL", fast: false, done: [], picks: [], left: DRAFT.board.map((b, i) => ({...b, r: i + 1}))};
}
function renderMock() {
  if (!draftReady()) return renderNotFound();
  document.title = `${DRAFT.draftYear} NFL Mock Draft Simulator | League In 5`;
  const want = (new URLSearchParams(location.search).get("team") || "").toUpperCase();
  const team = [want, savedTeam()].find(a => STANDINGS.teams[a]) || draftPicks()[0].team;
  mockReset(team, [1, 2, 3].find(r => mockTeamPicks(team, r).length) || 1);
  app.innerHTML = `
  <section class="team-hero week-hero" ${DRAFT_HERO}>
    <div class="wrap">
      <a class="back" href="/draft" data-link>← Draft order</a>
      <div class="crumb">${DRAFT.draftYear} NFL Draft</div>
      <h1>Mock Draft Simulator</h1>
      <div class="sub"><span>Pick a team, get on the clock and make the calls. The other teams draft around you.</span></div>
    </div>
  </section>
  <div class="wrap mock" id="mock"></div>`;
  drawMock(false);
  afterRender();
}
document.addEventListener("change", e => {
  if (!MOCK || !e.target.matches("[data-md-team]")) return;
  MOCK.team = e.target.value; drawMock(false);
  document.querySelector("[data-md-team]")?.focus();
});
document.addEventListener("click", e => {
  const b = e.target.closest("#mock button");
  if (!b || !MOCK) return;
  const m = b.dataset;
  if (m.mdRounds) { MOCK.rounds = +m.mdRounds; drawMock(false); document.querySelector(`[data-md-rounds="${m.mdRounds}"]`)?.focus(); }
  else if ("mdStart" in m) { MOCK.picks = draftPicks().filter(p => p.round <= MOCK.rounds); MOCK.stage = "live"; drawMock(true); mockStep(); }
  else if (m.mdPos) { MOCK.pos = m.mdPos; drawMock(false); document.querySelector(`[data-md-pos="${m.mdPos}"]`)?.focus({preventScroll: true}); }
  else if (m.mdPick) {
    const pl = MOCK.left.find(x => x.r === +m.mdPick);
    if (pl && mockOnClock()?.team === MOCK.team) { MOCK.pos = "ALL"; mockTake(pl, true); mockStep(); }
  }
  else if ("mdSkip" in m) mockSkip();
  else if ("mdAgain" in m) { mockReset(MOCK.team, MOCK.rounds); drawMock(true); }
  else if ("mdShare" in m) {
    const mine = MOCK.done.filter(d => d.byUser), url = `${SITE_URL}/mock-draft`;
    const text = `My ${DRAFT.draftYear} ${nick(MOCK.team)} mock draft:\n${mine.map(d => `No. ${d.pick.overall}: ${d.player.n}, ${d.player.p}, ${d.player.s}`).join("\n")}`;
    if (navigator.share) { navigator.share({title: "My mock draft", text, url}).catch(() => {}); return; }
    const l = b.querySelector("span");
    copyText(`${text}\n${url}`).then(ok => { l.textContent = ok ? "Copied" : "Copy failed"; setTimeout(() => { l.textContent = "Share my draft"; }, 1800); });
  }
});

// ---- archive of past editions (archive/*.json, written by pipeline/archive.py) ----
const fmtEdition = iso => new Date(iso + "T12:00:00").toLocaleDateString("en-US", {weekday:"long", month:"long", day:"numeric", year:"numeric"});
function renderArchive() {
  document.title = "Archive: Past Daily NFL Editions | League In 5";
  showLoading("Loading the archive…");
  optional("/archive/index.json").then(idx => {
    const list = idx?.editions || [];
    if (!list.length) return renderNotFound();
    app.innerHTML = `
    <section class="team-hero week-hero" style="--c1:#0c0e11;--c2:#15181d">
      <div class="wrap">
        <a class="back" href="/" data-link>← Today's edition</a>
        <div class="crumb">Every past edition</div>
        <h1>Archive</h1>
        <div class="sub"><span class="pill">${list.length} editions</span><span>Five stories for all 32 teams, every day</span></div>
      </div>
    </section>
    <div class="wrap arch-list">
      ${list.map(e => `<a class="arch-item" href="/archive/${esc(e.date)}" data-link>
        <div class="arch-date"><b>${esc(fmtEdition(e.date))}</b>${e.week ? `<span class="pill">${esc(e.week)}</span>` : ""}</div>
        <ul>${(e.top || []).map(t => `<li><span class="arch-lab">${esc(t.label)}</span>${esc(t.headline)}</li>`).join("")}</ul>
        <span class="go">Read this edition →</span>
      </a>`).join("")}
    </div>`;
    afterRender();
  });
}
function renderEdition(date) {
  showLoading(`Loading ${esc(date)}…`);
  optional(`/archive/${date}.json`).then(ed => {
    if (!ed || !ed.divisions) return renderNotFound();
    const label = fmtEdition(ed.date) + (ed.week ? " · " + ed.week : "");
    document.title = `NFL News ${fmtEdition(ed.date).replace(/^\w+, /, "")}: 5 Stories for All 32 Teams | League In 5`;
    app.innerHTML = `
    <section class="team-hero week-hero" style="--c1:#0c0e11;--c2:#15181d">
      <div class="wrap">
        <a class="back" href="/archive" data-link>← All editions</a>
        <div class="crumb">Archive · ${esc(ed.week || "")}</div>
        <h1>${esc(fmtEdition(ed.date))}</h1>
        <div class="sub"><span>${esc(ed.intro || "")}</span></div>
      </div>
    </section>
    ${(ed.top || []).length ? `<section class="block"><div class="wrap">
      <div class="sec-head"><div><p class="eyebrow">Top stories</p><h2>${esc(label)}</h2></div></div>
      <div class="top-grid">${ed.top.map((s, i) => `<article class="top-card${i === 0 ? " lead" : ""}">
        <span class="tag">${esc(s.label)}</span>${topHead(ed.date, s)}${s.dek ? `<p>${esc(s.dek)}</p>` : ""}${sourceLink(s.source)}${shareBar(storyUrl(ed.date, s.label), s.headline)}</article>`).join("")}</div>
    </div></section>` : ""}
    ${ed.divisions.map(d => `<section class="block"><div class="wrap">
      <div class="sec-head"><div><p class="eyebrow">${esc(d.conf)}</p><h2>${esc(d.name)}</h2></div></div>
      ${d.teams.map(t => `<div class="arch-team" id="${slug(t.abbr)}" style="${colorVars(t.abbr)}">
        <h3>${badge(t.abbr)}<a href="/team/${slug(t.abbr)}" data-link>${esc(title(t.name))}</a>${t.record ? `<span class="pill">${esc(t.record)}</span>` : ""}</h3>
        <div class="stories">${t.stories.map((s, i) => `<article class="story"><div class="num">${i + 1}</div>
          <div class="body"><span class="tag">${esc(s.cat)}</span><h2>${esc(s.text)}</h2>${s.summary ? `<p class="summary">${esc(s.summary)}</p>` : ""}${sourceLink(s.source)}</div></article>`).join("")}</div>
      </div>`).join("")}
    </div></section>`).join("")}`;
    afterRender();
  });
}

// ---- one page per top story (/story/YYYY-MM-DD/biggest-story) ----
function renderStory(date, sl) {
  showLoading("Loading the story…");
  optional(`/archive/${date}.json`).then(ed => {
    const top = ed?.top || [];
    const i = top.findIndex(s => storySlug(s.label) === sl);
    if (!ed || i < 0) return renderNotFound();
    const s = top[i], prev = top[i - 1], next = top[i + 1];
    document.title = `${s.headline} | League In 5`;
    const text = `${s.headline} ${s.dek || ""}`;
    const mentioned = ed.divisions.flatMap(d => d.teams).filter(t => new RegExp(`\\b${title(t.name).split(" ").slice(-1)[0]}\\b`).test(text));
    const url = safeUrl(s.source?.url);
    app.innerHTML = `
    <section class="team-hero week-hero" style="--c1:#0c0e11;--c2:#15181d">
      <div class="wrap">
        <a class="back" href="/archive/${esc(date)}" data-link>← ${esc(fmtEdition(date))}</a>
        <div class="crumb">${esc(s.label)} · ${esc(ed.week || "")}</div>
        <h1>${esc(s.headline)}</h1>
      </div>
    </section>
    <div class="wrap story-page">
      <p class="story-dek">${esc(s.dek || "")}</p>
      ${url ? `<p><a class="btn" href="${esc(url)}" target="_blank" rel="noopener nofollow">Read the full story at ${esc(s.source.name)} ↗</a></p>` : ""}
      ${shareBar(storyUrl(date, s.label), s.headline)}
      ${mentioned.length ? `<h2 class="day-h">In this story</h2><div class="picker-row bye-row">${mentioned.map(t => `<a class="chip chip-dark" href="/team/${slug(t.abbr)}" data-link>${badge(t.abbr)}${esc(title(t.name).split(" ").slice(-1)[0])}</a>`).join("")}</div>` : ""}
      <h2 class="day-h">More top stories from this edition</h2>
      <div class="arch-list story-more">${top.filter((_, k) => k !== i).map(t => `<a class="arch-item" href="${storyUrl(date, t.label)}" data-link><div class="arch-date"><span class="tag">${esc(t.label)}</span></div><b>${esc(t.headline)}</b></a>`).join("")}</div>
      <div class="week-nav">
        ${prev ? `<a class="btn btn-sm" href="${storyUrl(date, prev.label)}" data-link>← ${esc(prev.label)}</a>` : "<span></span>"}
        ${next ? `<a class="btn btn-sm" href="${storyUrl(date, next.label)}" data-link>${esc(next.label)} →</a>` : "<span></span>"}
      </div>
      <p><a class="see-all" href="/archive/${esc(date)}" data-link>Read all 160 stories from this edition →</a></p>
    </div>`;
    afterRender();
  });
}

// ---- score strip under the nav: the latest completed week's finals (from data/schedules.json) ----
function renderScoreStrip() {
  const el = document.getElementById("scorestrip");
  if (!el) return;
  const games = [];
  for (const [abbr, sc] of Object.entries(SCHEDULES?.teams || {})) {
    for (const g of sc.games) if (g.done && g.home) games.push({week: g.week, date: g.date, home: abbr, away: g.opp, hs: g.us, as: g.them});
  }
  if (!games.length) { el.hidden = true; return; }
  const wk = Math.max(...games.map(g => g.week));
  const list = games.filter(g => g.week === wk).sort((x, y) => x.date.localeCompare(y.date));
  const cls = (a, b) => a > b ? "" : "l";
  el.innerHTML = `<div class="wrap scorestrip-in" style="padding:0" role="region" aria-label="Week ${wk} final scores" tabindex="0"><a class="scorestrip-lab" href="/week/${wk}" data-link>Week ${wk} Finals</a>${list.map(g => `<div class="sc"><small>Final</small>
    <span class="${cls(g.as, g.hs)}">${esc(g.away)}</span><b class="${cls(g.as, g.hs)}">${g.as}</b>
    <span class="${cls(g.hs, g.as)}">${esc(g.home)}</span><b class="${cls(g.hs, g.as)}">${g.hs}</b></div>`).join("")}</div>`;
}

function renderNotFound() {
  app.innerHTML = `<section class="block"><div class="wrap"><h2 class="conf-title">Team not found</h2><p style="margin-top:16px"><a class="see-all" href="/" data-link>← Back to all 32 teams</a></p></div></section>`;
}

// Dropdown of all 32 teams for the signup forms (value = team abbreviation).
function teamOptions() {
  const opts = allTeams().slice().sort((a, b) => title(a.name).localeCompare(title(b.name)))
    .map(t => `<option value="${esc(t.abbr)}">${esc(title(t.name))}</option>`).join("");
  return `<option value="">Your team (optional)</option>${opts}`;
}
const savedTeam = () => { try { return localStorage.getItem("li5team") || ""; } catch (e) { return ""; } };

function renderWelcome() {
  document.title = "You're in | League In 5";
  const mine = allTeams().find(t => t.abbr === savedTeam());
  let robots = document.querySelector('meta[name="robots"]');
  if (!robots) { robots = document.createElement("meta"); robots.name = "robots"; document.head.appendChild(robots); }
  robots.content = "noindex";
  app.innerHTML = `
  <section class="hero welcome-hero">
    <div class="wrap hero-inner">
      <div class="edition"><span class="dot"></span>Subscription confirmed</div>
      <h1>You're in.<br><span>Welcome to League In 5.</span></h1>
      <p class="lede">Every NFL team, five stories each. We're getting the weekly email ready and you're on the list, so you'll hear from us when it starts. Until then, every team page refreshes each morning.</p>
      <div class="hero-actions">
        ${mine ? `<a class="btn" href="/team/${slug(mine.abbr)}" data-link>Open the ${esc(title(mine.name))} page →</a><a class="btn btn-ghost" href="/" data-link>Read today's stories</a>` : `<a class="btn" href="/" data-link>Read today's stories →</a>`}
      </div>
    </div>
  </section>
  <section class="block">
    <div class="wrap">
      <div class="sec-head"><div><p class="eyebrow">Two quick things</p><h2>Make sure it reaches you</h2></div></div>
      <div class="tips">
        <article class="top-card"><span class="tag">Step 1</span><h3>Add us to your contacts</h3><p>Save <b>hello@leaguein5.com</b> so the Wednesday email lands in your inbox, not spam or Promotions.</p></article>
        <article class="top-card"><span class="tag">Step 2</span><h3>Pick your team</h3><p>Bookmark your team's page for its five stories every day.</p><p><a class="see-all" href="/#afc" data-link>Find your team →</a></p></article>
      </div>
    </div>
  </section>`;
  afterRender();
}

// ---- About and Privacy pages ----
function renderInfo(kind) {
  const about = kind === "about";
  document.title = about ? "About League In 5 | 32 Teams, Five Stories, One League" : "Privacy Policy | League In 5";
  const body = about ? `
      <p>League In 5 covers all 32 NFL teams every day. Each team gets five short stories: its biggest story, an injury report, a player spotlight, a stat of the day and what's next. Add them up and you get 160 stories a day across the league.</p>
      <h2>How we work</h2>
      <p>Each edition is researched from news published in the last day or two. Every story links to the original article so you can read the full report. We write our own summaries and we check records, scores and stats against sources, not memory.</p>
      <p>We do not run betting picks, and we do not present rumors as fact.</p>
      <h2>The weekly email</h2>
      <p>Every Wednesday we send a free email that gets you ready for the week's games, with your team's stories first. <a href="/#newsletter" data-link>Join the list</a> and unsubscribe any time.</p>
      <h2>Independent</h2>
      <p>League In 5 is an independent publication. It is not affiliated with, endorsed by or sponsored by the NFL or any NFL team. Team names are used only to identify the teams we cover.</p>
      <h2>Contact</h2>
      <p>Corrections, questions and tips: <a href="mailto:hello@leaguein5.com">hello@leaguein5.com</a>. If we got something wrong, tell us and we will fix it.</p>`
  : `
      <p class="prose-date">Last updated December 12, 2026</p>
      <p>This policy explains what League In 5 (leaguein5.com) collects when you visit the site or join the weekly email, and what we do with it.</p>
      <h2>What you give us</h2>
      <p>If you join the weekly email, you give us your email address and, if you choose, your favorite team. We use them to send the League In 5 email and to put your team first. We do not sell your email address. You can unsubscribe with the link in any email, or write to us at <a href="mailto:hello@leaguein5.com">hello@leaguein5.com</a> and we will remove you.</p>
      <h2>Our email provider</h2>
      <p>The signup form sends your details to Kit (kit.com), the service that stores our list and delivers the email. Kit handles that data under its own privacy policy.</p>
      <h2>What stays on your device</h2>
      <p>When you pick a favorite team, your browser saves that choice in its local storage so the home page can show your team first. It stays on your device. We do not receive it, and you can clear it in your browser settings.</p>
      <h2>Server logs and hosting</h2>
      <p>The site is hosted on Cloudflare Pages. Like most hosts, Cloudflare processes technical data such as your IP address, browser type and the pages requested, to deliver the site and protect it from abuse. Game day pages request live scores from our own server, which fetches them from ESPN. Your browser does not contact ESPN directly for that.</p>
      <h2>Links to other sites</h2>
      <p>Each story links to a news source such as ESPN or a team site. Those sites have their own privacy practices.</p>
      <h2>Advertising</h2>
      <p>We may show ads on this site, including ads served by Google AdSense. Google and its partners may use cookies and similar technologies to show ads based on your visits to this and other sites. You can manage personalized ads in <a href="https://adssettings.google.com" rel="noopener">Google's Ads Settings</a> and learn more at <a href="https://policies.google.com/technologies/ads" rel="noopener">how Google uses data from sites that use its services</a>. Where the law requires it, we ask for your consent before ads that use cookies appear.</p>
      <h2>Children</h2>
      <p>League In 5 is meant for a general audience and is not directed to children under 13. We do not knowingly collect personal information from them.</p>
      <h2>Changes</h2>
      <p>If we change this policy, we will update the date at the top of this page.</p>
      <h2>Contact</h2>
      <p>Questions about privacy: <a href="mailto:hello@leaguein5.com">hello@leaguein5.com</a>.</p>`;
  app.innerHTML = `
  <section class="team-hero week-hero" style="--c1:#0c0e11;--c2:#15181d">
    <div class="wrap">
      <a class="back" href="/" data-link>← All 32 teams</a>
      <div class="crumb">League In 5</div>
      <h1>${about ? "About League In 5" : "Privacy Policy"}</h1>
      <div class="sub"><span>${about ? "32 teams, five stories, one league" : "What we collect and why"}</span></div>
    </div>
  </section>
  <div class="wrap prose">${body}
  </div>`;
  afterRender();
}

function route() {
  stopLive();
  stopMock();
  if (/^\/welcome\/?$/.test(location.pathname)) return renderWelcome();
  const info = location.pathname.match(/^\/(about|privacy)\/?$/);
  if (info) return renderInfo(info[1]);
  const lg = location.pathname.match(/^\/league\/([a-z-]+)\/?$/);
  if (lg) return renderHub(lg[1]);
  const st = location.pathname.match(/^\/story\/(\d{4}-\d{2}-\d{2})\/([a-z0-9-]+)\/?$/);
  if (st) return renderStory(st[1], st[2]);
  const ar = location.pathname.match(/^\/archive(?:\/(\d{4}-\d{2}-\d{2}))?\/?$/);
  if (ar) return ar[1] ? renderEdition(ar[1]) : renderArchive();
  if (/^\/playoffs\/?$/.test(location.pathname)) return renderPlayoffs();
  if (/^\/draft\/?$/.test(location.pathname)) return renderDraft();
  if (/^\/mock-draft\/?$/.test(location.pathname)) return renderMock();
  const gd = location.pathname.match(/^\/gameday(?:\/(\d{4}-\d{2}-\d{2}))?\/?$/);
  if (gd) return renderGameDay(gd[1] || "");
  const w = location.pathname.match(/^\/week(?:\/(\d+))?\/?$/);
  if (w) return renderWeek(w[1] ? +w[1] : 0);
  const m = location.pathname.match(/^\/team\/([a-z]+)\/?$/);
  m ? renderTeam(m[1]) : renderHome();
}

// Newsletter signup (Kit form 10048046)
const KIT_FORM = "https://app.kit.com/forms/10048046/subscriptions";
document.addEventListener("submit", async e => {
  const form = e.target.closest("form.signup");
  if (!form) return;
  e.preventDefault();
  const msg = form.querySelector(".signup-msg");
  const btn = form.querySelector("button");
  const email = form.querySelector("input[type=email]").value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = "Please enter a valid email address."; msg.className = "signup-msg err"; return; }
  btn.disabled = true; btn.textContent = "Signing you up…";
  try {
    const team = form.querySelector("select[name=team]")?.value || "";
    const send = async withTeam => {
      const body = new FormData(); body.append("email_address", email);
      if (withTeam && team) body.append("fields[favorite_team]", team);
      const r = await fetch(KIT_FORM, { method: "POST", body, headers: { Accept: "application/json" } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || (j.status && j.status !== "success")) throw new Error(j.errors?.messages?.join(" ") || "error");
    };
    // If the form can't take the team field, still sign the person up without it.
    try { await send(true); } catch (e) { if (!team) throw e; await send(false); }
    if (team) { try { localStorage.setItem("li5team", team); } catch (e) {} }
    form.classList.add("done");
    msg.textContent = "Almost there! Check your inbox and tap the button in our email to confirm.";
    msg.className = "signup-msg ok";
  } catch (err) {
    msg.textContent = "Something went wrong. Please try again in a moment.";
    msg.className = "signup-msg err";
    btn.disabled = false; btn.textContent = "Get the weekly email";
  }
});

document.addEventListener("click", e => {
  const a = e.target.closest("a[data-link]");
  if (!a || e.metaKey || e.ctrlKey) return;
  const url = new URL(a.href);
  if (url.origin !== location.origin) return;
  e.preventDefault();
  if (url.pathname === location.pathname && url.hash) {
    history.pushState(null, "", url.pathname + url.hash);
    document.querySelector(url.hash)?.scrollIntoView({behavior:"smooth"});
    return;
  }
  history.pushState(null, "", url.pathname + url.search + url.hash);
  NAVIGATED = true;
  route();
});

// Team picker buttons, and the conference filter on the league pages.
document.addEventListener("click", e => {
  const sb = e.target.closest(".share-bar button");
  if (sb) {
    const bar = sb.closest(".share-bar"), url = bar.dataset.shareUrl, text = bar.dataset.shareText;
    const label = sb.querySelector("span"), was = label.textContent;
    const flash = msg => { label.textContent = msg; setTimeout(() => { label.textContent = was; }, 1800); };
    if (sb.hasAttribute("data-share") && navigator.share) { navigator.share({title: text, text, url}).catch(() => {}); return; }
    copyText(url).then(ok => flash(ok ? "Link copied" : "Copy failed"));
    return;
  }
  const set = e.target.closest("[data-set-team]");
  if (set) {
    try { localStorage.setItem("li5team", set.dataset.setTeam); } catch (err) {}
    set.outerHTML = setTeamBtn(set.dataset.setTeam);
    return;
  }
  if (e.target.closest("[data-clear-team]")) {
    try { localStorage.removeItem("li5team"); } catch (err) {}
    route();
    return;
  }
  const f = e.target.closest("[data-hub-filter]");
  if (f) {
    document.querySelectorAll("[data-hub-filter]").forEach(b => b.classList.toggle("on", b === f));
    document.querySelectorAll(".hub [data-conf]").forEach(sec => { sec.hidden = f.dataset.hubFilter !== "all" && sec.dataset.conf !== f.dataset.hubFilter; });
  }
});
window.addEventListener("popstate", () => { NAVIGATED = true; route(); });
document.getElementById("yr").textContent = new Date().getFullYear();

// Standings and schedules are optional: if either file is missing the page still renders without them.
const optional = path => fetch(path, {cache:"no-cache"}).then(r => r.ok ? r.json() : null).catch(() => null);
Promise.all([
  fetch("/stories.json", {cache:"no-cache"}).then(r => r.json()),
  optional("/data/standings.json"),
  optional("/data/schedules.json"),
  optional("/data/breaking.json"),
  optional("/data/recaps.json"),
  optional("/data/draft.json")
])
  .then(([d, st, sc, br, rc, dr]) => {
    DATA = d; STANDINGS = st; SCHEDULES = sc; BREAKING = br; RECAPS = rc; DRAFT = dr;
    renderScoreStrip();
    document.querySelectorAll("select.team-select[data-fill]").forEach(s => { s.innerHTML = teamOptions(); });
    route();
  })
  .catch(() => { app.innerHTML = `<div class="loading">Today's edition couldn't load. Please refresh.</div>`; });
