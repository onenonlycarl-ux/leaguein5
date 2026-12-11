// Turns ESPN's public NFL scoreboard JSON into the small shape the site needs.
// Kept separate from the request handler so it can be tested without a network.
const FIX = { WSH: "WAS", JAC: "JAX", LA: "LAR" }; // ESPN spelling -> ours

export function parseScoreboard(data) {
  const games = [];
  for (const ev of (data && data.events) || []) {
    const comp = (ev.competitions || [])[0];
    if (!comp) continue;
    const side = ha => (comp.competitors || []).find(c => c.homeAway === ha);
    const home = side("home"), away = side("away");
    if (!home || !away) continue;
    const ab = c => { const a = c.team && c.team.abbreviation; return FIX[a] || a; };
    const st = comp.status || ev.status || {};
    const type = st.type || {};
    const state = ["pre", "in", "post"].includes(type.state) ? type.state : "pre";
    const num = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };
    games.push({
      home: ab(home), away: ab(away),
      hs: state === "pre" ? null : num(home.score),
      as: state === "pre" ? null : num(away.score),
      state,                                   // pre, in or post
      period: num(st.period),
      clock: st.displayClock || "",
      detail: type.shortDetail || "",          // e.g. "Q3 4:12", "Halftime", "Final"
      date: ev.date || comp.date || "",
    });
  }
  return games;
}
