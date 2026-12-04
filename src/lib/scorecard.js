// The scorecard: how the site's method did, replayed over finished games.
//
// Graded on DraftKings' real main lines (lib/dkLines.js). For every NBA game in
// the window where the book posted a line for the player, his last-10 record
// at that exact number is read from the games before it; every prop that had
// cleared 8 or more of the 10 is graded on whether he went over. `baseline` is
// every posted line, so the page can say how often the over hits at all.
//
// It used to grade on a line the app made up (his median, minus a half), which
// a player in form clears far more often than a book's number: 70-75% where the
// real lines run near 50% (Alex, Dec 4).
//
// The ladder section still builds its own rungs (his second-worst of the last
// 10): it tests whether the stress test separates rungs, not book lines.

import { stressTest } from "./stressTest.js";
import { isMainMarketRow } from "./mainMarkets.js";

export const SCORE_MARKETS = [
  { id: "pts", label: "Points", get: (g) => g.pts },
  { id: "reb", label: "Rebounds", get: (g) => (g.oreb || 0) + (g.dreb || 0) },
  { id: "ast", label: "Assists", get: (g) => g.ast },
  { id: "3pm", label: "3-pointers", get: (g) => g.fg3m || 0 },
  { id: "pra", label: "Pts + Reb + Ast", get: (g) => g.pts + (g.oreb || 0) + (g.dreb || 0) + g.ast },
  { id: "pr", label: "Pts + Reb", get: (g) => g.pts + (g.oreb || 0) + (g.dreb || 0) },
  { id: "pa", label: "Pts + Ast", get: (g) => g.pts + g.ast },
];

const ET_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });

export const scorecardCutoff = (days, now = Date.now()) => ET_DAY.format(new Date(now - days * 864e5));

// Event ids of every game in the window, for fetching their DraftKings lines.
export function scorecardEventIds(players, days, now = Date.now()) {
  const cutoff = scorecardCutoff(days, now);
  const ids = new Set();
  (players || []).forEach((p) => (p.games || []).forEach((g) => {
    if (g.eventId && g.date && g.date >= cutoff && (g.minutes || 0) > 0) ids.add(String(g.eventId));
  }));
  return [...ids];
}

const tally = () => ({ n: 0, hits: 0 });
const LADDER_IDS = new Set(["pts", "pra", "pr", "pa"]);

// A ladder-style rung on the games before: the line his second-worst of the
// last 10 cleared (so 9 of 10 by construction), kept only when the last 5 all
// cleared and 85% of this season's earlier games did -- the ladder page's gates.
function ladderRung(prior, get) {
  const vals = prior.map(get);
  const last10 = vals.slice(-10);
  const sorted = [...last10].sort((a, b) => a - b);
  const rung = Math.floor(sorted[1]) - 0.5;
  if (rung < 4.5) return null;
  if (vals.slice(-5).some((v) => v <= rung)) return null;
  const season = prior[prior.length - 1].season;
  const sz = prior.filter((g) => g.season === season).map(get);
  if (sz.length < 8 || sz.filter((v) => v > rung).length / sz.length < 0.85) return null;
  return rung;
}
const add = (t, won) => { t.n += 1; if (won) t.hits += 1; };

export function buildScorecard(players, { days = 30, now = Date.now(), dkLines = {} } = {}) {
  const cutoff = scorecardCutoff(days, now);
  const overall = tally();
  const baseline = tally();
  const bands = { 10: tally(), 9: tally(), 8: tally() };
  // The stress test is built for rungs well under a player's usual, so it is
  // checked on ladder-style rungs; at the feed's median line nearly every prop fails it.
  const ladder = { all: tally(), pass: tally(), fail: tally(), untested: tally() };
  const byMarket = new Map(SCORE_MARKETS.map((m) => [m.id, { label: m.label, ...tally() }]));
  const byDay = new Map();

  (players || []).forEach((p) => {
    const games = (p.games || []).filter((g) => (g.minutes || 0) > 0);
    for (let i = 10; i < games.length; i++) {
      const game = games[i];
      if (!game.date || game.date < cutoff) continue;
      const prior = games.slice(0, i);
      SCORE_MARKETS.forEach((m) => {
        if (LADDER_IDS.has(m.id)) {
          const rung = ladderRung(prior, m.get);
          if (rung != null) {
            const wonL = m.get(game) > rung;
            add(ladder.all, wonL);
            const stL = stressTest(prior, m.get, rung, null);
            add(ladder[stL ? stL.verdict : "untested"], wonL);
          }
        }
        const ev = game.eventId && dkLines[String(game.eventId)];
        const line = ev && p.espnId && ev[String(p.espnId)] && ev[String(p.espnId)][m.id];
        if (!Number.isFinite(line) || !isMainMarketRow("nba", { marketId: m.id, line })) return;
        const won = m.get(game) > line;
        add(baseline, won);
        const cleared = prior.slice(-10).map(m.get).filter((v) => v > line).length;
        if (cleared < 8) return;
        add(overall, won);
        add(bands[cleared], won);
        add(byMarket.get(m.id), won);
        const d = byDay.get(game.date) || { date: game.date, ...tally() };
        add(d, won);
        byDay.set(game.date, d);
      });
    }
  });

  return {
    days, overall, baseline, ladder,
    bands: [10, 9, 8].map((k) => ({ cleared: k, claim: k / 10, ...bands[k] })),
    markets: [...byMarket.values()].filter((m) => m.n).sort((a, b) => b.n - a.n),
    byDay: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}
