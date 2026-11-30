// The scorecard: how the site's own method did, replayed over finished games.
//
// For every NBA game in the window, each player's props are rebuilt from only
// what was known before tip: the feed's line off his earlier games, his last-10
// record at that line, and the stress test on his earlier games. Every prop
// that had cleared 8 or more of its last 10 is graded against the game that
// followed. Nothing is stored and nothing is projected -- it is the same logs
// the feed reads, so anyone can check it.
//
// The board's own exclusions apply: no 0.5 lines, nothing under half the
// player's recent average (a line the log almost never misses says little).

import { stressTest } from "./stressTest.js";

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

// The feed's line: the player's own median, minus a half step.
function fairLine(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted[Math.floor((sorted.length - 1) / 2)];
  return Math.max(0.5, mid - 0.5);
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

export function buildScorecard(players, { days = 30, now = Date.now() } = {}) {
  const cutoff = ET_DAY.format(new Date(now - days * 864e5));
  const overall = tally();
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
        const vals = prior.map(m.get);
        const line = fairLine(vals);
        if (line <= 0.5) return;
        const last10 = vals.slice(-10);
        const cleared = last10.filter((v) => v > line).length;
        if (cleared < 8) return;
        const avg = last10.reduce((a, b) => a + b, 0) / 10;
        if (avg > 0 && line < avg * 0.5) return;
        const won = m.get(game) > line;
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
    days, overall, ladder,
    bands: [10, 9, 8].map((k) => ({ cleared: k, claim: k / 10, ...bands[k] })),
    markets: [...byMarket.values()].filter((m) => m.n).sort((a, b) => b.n - a.n),
    byDay: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}
