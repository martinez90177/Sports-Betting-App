// DraftKings' real main lines for finished games, and the track record graded
// on them.
//
// The Board strip and the Scorecard used to grade against a line the app made
// up (the player's median over every earlier game, minus a half). For anyone
// in form that line sits under where a book would put it, so the rates read
// 70-75% while nobody could have bet those numbers (Alex, Dec 4). ESPN keeps
// DraftKings' prop board for games already played, so the record is graded on
// the line that was actually posted.
//
// Each main line comes as an over/under pair with no side label; only the
// number is needed. A finished game's lines never change, so they are kept in
// localStorage for good (an empty answer too, so a game with no props is not
// asked for again).

import { isMainMarketRow } from "./mainMarkets.js";

const LEAGUE_PATH = { nba: "basketball/leagues/nba", nfl: "football/leagues/nfl", wnba: "basketball/leagues/wnba" };

const MAIN_LINE_MARKET = {
  "Total Points": "pts",
  "Total Rebounds": "reb",
  "Total Assists": "ast",
  "Total 3-Point Field Goals": "3pm",
  "Total Points and Assists": "pa",
  "Total Points and Rebounds": "pr",
  "Total Assists and Rebounds": "ra",
  "Total Points, Rebounds, and Assists": "pra",
  "Total Passing Yards": "passYds",
  "Total Passing Touchdowns": "passTd",
  "Total Rushing Yards": "rushYds",
  "Total Receiving Yards": "recYds",
  "Total Receptions": "rec",
  "Total Passing Plus Rushing Yards": "passRushYds",
  "Total Rushing Plus Receiving Yards": "scrim",
};

const CACHE = "dkmain_v1";
const memo = new Map();

// { [espnAthleteId]: { [market]: line } } for one finished game; {} when the
// book posted nothing for it; null when the request failed (not cached).
export async function fetchDkMainLines(sport, eventId) {
  if (!LEAGUE_PATH[sport] || !eventId) return null;
  const key = `${CACHE}:${sport}:${eventId}`;
  if (memo.has(key)) return memo.get(key);
  try {
    const stored = localStorage.getItem(key);
    if (stored) { const v = JSON.parse(stored); memo.set(key, v); return v; }
  } catch {}
  const url = (page) => `https://sports.core.api.espn.com/v2/sports/${LEAGUE_PATH[sport]}/events/${eventId}/competitions/${eventId}/odds/100/propBets?limit=1000&page=${page}`;
  try {
    const res = await fetch(url(1));
    if (!res.ok) return res.status === 404 ? {} : null;
    const first = await res.json();
    const rest = await Promise.all(Array.from({ length: Math.min(4, (first.pageCount || 1) - 1) }, (_, k) =>
      fetch(url(k + 2)).then((r) => (r.ok ? r.json() : null))));
    if (rest.some((x) => x == null)) return null;
    const value = {};
    [first, ...rest].flatMap((x) => x.items || []).forEach((i) => {
      const name = String((i.type && i.type.name) || "").replace(/\s*\(incl\. overtime\)$/, "");
      const market = MAIN_LINE_MARKET[name];
      const id = i.athlete && i.athlete.$ref && (i.athlete.$ref.match(/athletes\/(\d+)/) || [])[1];
      const line = i.current && i.current.target && Number(i.current.target.value);
      if (!market || !id || !Number.isFinite(line)) return;
      (value[id] = value[id] || {})[market] = line;
    });
    memo.set(key, value);
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
    return value;
  } catch {
    return null;
  }
}

// Fetches every event in `ids`, six at a time. Resolves to { [eventId]: lines }
// for the ones that answered.
export async function fetchDkMainLinesMany(sport, ids, limit = 6) {
  const out = {};
  const queue = [...new Set(ids.map(String))];
  const worker = async () => {
    while (queue.length) {
      const id = queue.shift();
      const v = await fetchDkMainLines(sport, id);
      if (v) out[id] = v;
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, worker));
  return out;
}

// Event ids of the games in the last `days` days across these feed rows.
export function eventIdsInWindow(rows, cutoff) {
  const ids = new Set();
  (rows || []).forEach((r) => {
    const { dates, eventIds } = r;
    if (!dates || !eventIds) return;
    for (let i = dates.length - 1; i >= 0 && dates[i] && dates[i] >= cutoff; i--) {
      if (eventIds[i]) ids.add(String(eventIds[i]));
    }
  });
  return [...ids];
}

const tally = () => ({ n: 0, hits: 0 });
const add = (t, won) => { t.n += 1; if (won) t.hits += 1; };

// The track record on DraftKings' lines. For each finished game in the window
// where the book posted a main line for the player: he qualifies when he had
// cleared that exact number in 8 or more of his previous 10 games, and is
// graded on whether he went over it. `baseline` is every posted line, for
// context: how often the over hit on the book's number at all.
export function gradeOnDkLines(rows, sport, linesByEvent, cutoff) {
  const qualified = tally();
  const baseline = tally();
  const bands = { 10: tally(), 9: tally(), 8: tally() };
  const byMarket = new Map();
  const byDay = new Map();
  (rows || []).forEach((r) => {
    const { values, dates, eventIds } = r;
    if (r.isBinary || !values || !dates || !eventIds || !r.espnId) return;
    for (let i = 10; i < values.length; i++) {
      const d = dates[i];
      if (!d || d < cutoff) continue;
      const ev = linesByEvent[String(eventIds[i])];
      const line = ev && ev[String(r.espnId)] && ev[String(r.espnId)][r.marketId];
      if (!Number.isFinite(line)) continue;
      if (!isMainMarketRow(sport, { marketId: r.marketId, line })) continue;
      const won = values[i] > line;
      add(baseline, won);
      const cleared = values.slice(i - 10, i).filter((v) => v > line).length;
      if (cleared < 8) continue;
      add(qualified, won);
      add(bands[cleared], won);
      const k = r.marketLabel || r.marketId;
      const m = byMarket.get(k) || { label: k, ...tally() };
      add(m, won);
      byMarket.set(k, m);
      const day = String(d).slice(0, 10);
      const dd = byDay.get(day) || { date: day, ...tally() };
      add(dd, won);
      byDay.set(day, dd);
    }
  });
  return {
    sport, n: qualified.n, hits: qualified.hits, baseline,
    bands: [10, 9, 8].map((k) => ({ cleared: k, claim: k / 10, ...bands[k] })),
    markets: [...byMarket.values()].sort((a, b) => b.n - a.n),
    byDay: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}
