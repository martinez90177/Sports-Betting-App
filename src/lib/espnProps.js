// Sportsbook player-prop prices, from ESPN's own feed of DraftKings' board.
//
// ESPN carries DraftKings' "milestone" markets -- 15+, 20+, 25+ points and the
// like -- each with an American price. A milestone is one-sided, so "23+
// points" is exactly an Over 22.5, and its price is a real book number for the
// over at that line. (ESPN's plain over/under pairs carry no side label, and
// on football no price at all, so they are not used.)
//
// Free, CORS-open, and fetched only for the game a player page is open on.

const LEAGUE_PATH = { nba: "basketball/leagues/nba", nfl: "football/leagues/nfl", wnba: "basketball/leagues/wnba" };

// ESPN market name -> the app's market id.
const MILESTONE_MARKET = {
  "Points Milestones": "pts",
  "Rebounds Milestones": "reb",
  "Assists Milestones": "ast",
  "3-Point Field Goals Milestones": "3pm",
  "Steals Milestones": "stl",
  "Blocks Milestones": "blk",
  "Steals + Blocks Milestones": "stk",
  "Points + Assists + Rebounds Milestones": "pra",
  "Points + Rebounds Milestones": "pr",
  "Points + Assists Milestones": "pa",
  "Rebounds + Assists Milestones": "ra",
  "Passing Yards Milestones": "passYds",
  "Rushing Yards Milestones": "rushYds",
  "Receiving Yards Milestones": "recYds",
  "Receptions Milestones": "rec",
  "Rushing + Receiving Yards Milestones": "scrim",
  "Passing + Rushing Yards Milestones": "passRushYds",
};

const TTL_MS = 10 * 60 * 1000;
const memo = new Map();

// { [espnAthleteId]: { [market]: [{ at, american, book }] } } for one game,
// or null when the book has nothing posted for it.
export async function fetchBookMilestones(sport, eventId) {
  if (!LEAGUE_PATH[sport] || !eventId) return null;
  const key = `${sport}:${eventId}`;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  let value = null;
  try {
    // A full NFL board runs past 1,000 items, so every page is read: the
    // milestone ladders sit on the second one.
    const url = (page) => `https://sports.core.api.espn.com/v2/sports/${LEAGUE_PATH[sport]}/events/${eventId}/competitions/${eventId}/odds/100/propBets?limit=1000&page=${page}`;
    const res = await fetch(url(1));
    if (res.ok) {
      const j = await res.json();
      const rest = await Promise.all(Array.from({ length: Math.min(4, (j.pageCount || 1) - 1) }, (_, k) =>
        fetch(url(k + 2)).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
      const items = [j, ...rest].flatMap((x) => (x && x.items) || []);
      value = {};
      items.forEach((i) => {
        const market = MILESTONE_MARKET[i.type && i.type.name];
        const id = i.athlete && i.athlete.$ref && (i.athlete.$ref.match(/athletes\/(\d+)/) || [])[1];
        const at = i.current && i.current.target && Number(i.current.target.value);
        // ESPN posts football's rungs with no price at all; they are kept
        // with a null price, so a page can still show which rungs exist.
        const raw = i.odds && i.odds.american && Number(String(i.odds.american.value).replace("EVEN", "100"));
        const american = Number.isFinite(raw) ? raw : null;
        if (!market || !id || !Number.isFinite(at)) return;
        if (american == null && sport !== "nfl") return;
        const A = (value[id] = value[id] || {});
        const list = (A[market] = A[market] || []);
        if (!list.some((x) => x.at === at)) list.push({ at, american, book: "DraftKings" });
      });
      Object.values(value).forEach((A) => Object.values(A).forEach((list) => list.sort((a, b) => a.at - b.at)));
      if (!Object.keys(value).length) value = null;
    }
  } catch {
    value = null;
  }
  memo.set(key, { at: Date.now(), value });
  return value;
}

// The book's price for Over `line` in `market`, when it posts the matching
// milestone: Over 22.5 is "23+". Null when it does not.
export function bookPriceForOver(milestones, espnId, market, line) {
  if (!milestones || !espnId || !Number.isFinite(line)) return null;
  const list = (milestones[String(espnId)] || {})[market];
  if (!list) return null;
  const need = Math.floor(line) + 1;
  const m = list.find((x) => x.at === need);
  if (!m || m.american == null) return null;
  const a = m.american;
  const prob = a < 0 ? -a / (-a + 100) : 100 / (a + 100);
  return { american: a, prob, label: `${need}+`, book: m.book };
}

// When the book has not posted the exact rung, its closest priced one: the
// feed's lines are set from the player's own log, so 23+ is often missing
// while 20+ and 25+ are there. Close means within a rung or two (15% of the
// line, at least one); the label always names the rung actually priced, so a
// reader never takes it for the row's own line. Lower rung wins a tie.
export function nearestBookOver(milestones, espnId, market, line) {
  if (!milestones || !espnId || !Number.isFinite(line)) return null;
  const list = ((milestones[String(espnId)] || {})[market] || []).filter((x) => x.american != null);
  if (!list.length) return null;
  const need = Math.floor(line) + 1;
  const reach = Math.max(1, Math.round(need * 0.15));
  let best = null;
  list.forEach((x) => {
    const d = Math.abs(x.at - need);
    if (d === 0 || d > reach) return;
    if (!best || d < best.d || (d === best.d && x.at < best.x.at)) best = { x, d };
  });
  if (!best) return null;
  const a = best.x.american;
  const prob = a < 0 ? -a / (-a + 100) : 100 / (a + 100);
  return { american: a, prob, label: `${best.x.at}+`, at: best.x.at, book: best.x.book };
}
