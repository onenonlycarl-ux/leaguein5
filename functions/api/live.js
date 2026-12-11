// GET /api/live: live NFL scores for the game day pages.
// Cloudflare Pages Function. Fetches ESPN's public scoreboard, trims it, and caches the result at the
// edge for 20 seconds so ESPN is asked about three times a minute no matter how many people watch.
import { parseScoreboard } from "../_lib/espn.js";

const SOURCE = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard";
const TTL = 20;

export async function onRequestGet({ request, waitUntil }) {
  const cache = caches.default;
  const key = new Request(new URL(request.url).origin + "/api/live", { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return hit;
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${TTL}` };
  try {
    const r = await fetch(SOURCE, { headers: { "user-agent": "leaguein5-live/1.0" }, cf: { cacheTtl: TTL } });
    if (!r.ok) throw new Error("source " + r.status);
    const games = parseScoreboard(await r.json());
    const res = new Response(JSON.stringify({ updated: new Date().toISOString(), games }), { headers });
    waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (e) {
    // Scores are a bonus: on any failure send an empty list so the page keeps its normal preview.
    return new Response(JSON.stringify({ updated: null, games: [] }), { status: 200, headers: { ...headers, "cache-control": "public, max-age=10" } });
  }
}
