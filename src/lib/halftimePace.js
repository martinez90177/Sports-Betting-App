// Cash pace: how early a line was cleared, from each game's play-by-play.
//
// ESPN's game summary lists every play with its quarter. A made shot names the
// scorer first and the passer second when there is an assist; a rebound names
// the rebounder. Summed by quarter, that gives a player's points, rebounds and
// assists at halftime and after three quarters -- the same totals the box
// score ends on, just earlier. About half a megabyte a game, so it is fetched
// only when asked for, and each game is kept once fetched.

const memo = new Map();
const PATH = { nba: "basketball/nba", wnba: "basketball/wnba" };

async function fetchPlays(sport, eventId) {
  const key = `${sport}:${eventId}`;
  if (memo.has(key)) return memo.get(key);
  const p = fetch(`https://site.api.espn.com/apis/site/v2/sports/${PATH[sport]}/summary?event=${eventId}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j && Array.isArray(j.plays) ? j.plays : null))
    .catch(() => null);
  memo.set(key, p);
  const v = await p;
  if (!v) memo.delete(key); // a failed read is retried next time
  return v;
}

// { pts, reb, ast } after each quarter (cumulative), for one player.
function byQuarter(plays, athleteId) {
  const id = String(athleteId);
  const q = [1, 2, 3, 4].map(() => ({ pts: 0, reb: 0, ast: 0 }));
  plays.forEach((pl) => {
    const per = Math.min(4, (pl.period && pl.period.number) || 0); // overtime counts with the fourth
    if (!per) return;
    const who = (pl.participants || []).map((x) => x.athlete && String(x.athlete.id));
    const kind = String((pl.type && pl.type.text) || "").toLowerCase();
    if (pl.scoringPlay && who[0] === id) q[per - 1].pts += pl.scoreValue || 0;
    if (pl.scoringPlay && who[1] === id && /assist/i.test(pl.text || "")) q[per - 1].ast += 1;
    if (kind.includes("rebound") && who[0] === id) q[per - 1].reb += 1;
  });
  const cum = [];
  q.reduce((acc, x) => { const c = { pts: acc.pts + x.pts, reb: acc.reb + x.reb, ast: acc.ast + x.ast }; cum.push(c); return c; }, { pts: 0, reb: 0, ast: 0 });
  return cum;
}

// games: the player's last games, each with an eventId. get: market value from {pts, reb, ast}.
export async function cashPace(sport, athleteId, games, get, line) {
  const rows = await Promise.all(games.map(async (g) => {
    const plays = await fetchPlays(sport, g.eventId);
    if (!plays) return null;
    const c = byQuarter(plays, athleteId);
    return { date: g.date, half: get(c[1]), q3: get(c[2]), final: get(c[3]) };
  }));
  const ok = rows.filter(Boolean);
  const count = (f) => ok.filter(f).length;
  return {
    n: ok.length,
    missing: rows.length - ok.length,
    byHalf: count((r) => r.half > line),
    byQ3: count((r) => r.q3 > line),
    onPaceAtHalf: count((r) => r.half >= line / 2),
    final: count((r) => r.final > line),
    rows: ok,
  };
}
