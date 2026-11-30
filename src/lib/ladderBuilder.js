// The ladder builder: tonight's safest alt-line overs, assembled into one
// ticket at a target price.
//
// Every rung is a real DraftKings milestone ("25+ points") with its posted
// price -- nothing here is priced from a hit rate. A rung becomes a leg only
// if the player is one of his team's leading options, is not listed out or
// questionable, and the rung clears every gate below on his own log:
//
//   last 5      every game
//   last 10     9 or more
//   season      85% or more, over at least 8 games
//   stress test passes the cold, low-shot and blowout checks (lib/stressTest)
//   price       between -900 and -250: shorter is filler, longer is not a ladder leg
//
// Each player gets one leg, at the market and rung that holds up best; legs
// are added strongest first until the ticket reaches the target price, five
// legs at most. Fewer legs beats a weak one added for price.

import { stressTest } from "./stressTest.js";

export const LADDER_MARKETS = [
  { id: "pts", label: "Points", get: (g) => g.pts },
  { id: "pra", label: "Pts + Reb + Ast", get: (g) => g.pts + (g.oreb || 0) + (g.dreb || 0) + g.ast },
  { id: "pr", label: "Pts + Reb", get: (g) => g.pts + (g.oreb || 0) + (g.dreb || 0) },
  { id: "pa", label: "Pts + Ast", get: (g) => g.pts + g.ast },
];

export const PRICE_SHORT = -900;
export const PRICE_LONG = -250;
export const MAX_LEGS = 5;
const MAX_PER_GAME = 2;
const SEASON_MIN_GAMES = 8;
const PRIMARY_PER_TEAM = 3;
const PRIMARY_MIN_MINUTES = 28;

export const toDecimal = (a) => (a < 0 ? 1 + 100 / -a : 1 + a / 100);
export const toAmerican = (d) => (d >= 2 ? Math.round((d - 1) * 100) : Math.round(-100 / (d - 1)));
export const fmtAmerican = (a) => (a > 0 ? `+${a}` : `−${Math.abs(a)}`);

const played = (g) => (g.minutes || 0) > 0;
const regular = (g) => g.seasonType !== "post";
function rec(vals, line) {
  const hits = vals.filter((v) => v > line).length;
  return { hits, n: vals.length, rate: vals.length ? hits / vals.length : 0 };
}

// A team's leading options this season: most points among real-minutes players.
export function primaryPlayers(players, team, season) {
  return players
    .filter((p) => p.team === team)
    .map((p) => {
      const gs = (p.games || []).filter((g) => g.season === season && regular(g) && played(g));
      if (gs.length < SEASON_MIN_GAMES) return null;
      const min = gs.reduce((a, g) => a + g.minutes, 0) / gs.length;
      const ppg = gs.reduce((a, g) => a + g.pts, 0) / gs.length;
      return min >= PRIMARY_MIN_MINUTES ? { p, ppg, min } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.ppg - a.ppg)
    .slice(0, PRIMARY_PER_TEAM)
    .map((x) => x.p);
}

// Every rung DraftKings posts for one player and market, graded.
function gradeRungs(player, market, rungs, season) {
  const all = (player.games || []).filter(played);
  const seasonGames = all.filter((g) => g.season === season && regular(g));
  const vals = (gs) => gs.map(market.get);
  return rungs.map((r) => {
    const line = r.at - 0.5;
    const l5 = rec(vals(all.slice(-5)), line);
    const l10 = rec(vals(all.slice(-10)), line);
    const szn = rec(vals(seasonGames), line);
    const stress = stressTest(all, market.get, line, null);
    const fails = [];
    if (r.american < PRICE_SHORT) fails.push(`priced ${fmtAmerican(r.american)}, past ${PRICE_SHORT}`);
    if (r.american > PRICE_LONG) fails.push(`priced ${fmtAmerican(r.american)}, shorter than ladder legs`);
    if (l5.hits < 5) fails.push(`last 5: ${l5.hits} of ${l5.n}`);
    if (l10.hits < 9) fails.push(`last 10: ${l10.hits} of ${l10.n}`);
    if (szn.n < SEASON_MIN_GAMES) fails.push(`only ${szn.n} games this season`);
    else if (szn.rate < 0.85) fails.push(`season: ${szn.hits} of ${szn.n}`);
    if (stress && stress.verdict === "fail") {
      const t = stress.failed.slice().sort((a, b) => a.rate - b.rate)[0];
      fails.push(`${t.label.toLowerCase()}: ${t.hits} of ${t.n}`);
    }
    const tested = stress ? stress.tests.filter((t) => t.gate != null && t.status !== "untested") : [];
    const weakest = tested.length ? Math.min(...tested.map((t) => t.rate)) : szn.rate;
    const quality = 0.35 * szn.rate + 0.25 * l10.rate + 0.4 * weakest;
    return {
      player, market, at: r.at, line, american: r.american,
      l5, l10, season: szn, stress, weakest, quality, fails, ok: fails.length === 0,
      floor: Math.min(...vals(all.slice(-10))),
    };
  });
}

// game: { id, eventId, away, home, date }; milestones: ESPN/DraftKings board for it.
export function ladderCandidates({ players, games, milestonesByEvent, season, statusFor }) {
  const legs = [];
  const rejected = [];
  games.forEach((game) => {
    const board = milestonesByEvent[game.eventId];
    [game.away, game.home].forEach((team) => {
      const opp = team === game.away ? game.home : game.away;
      primaryPlayers(players, team, season).forEach((p) => {
        const status = statusFor(p.espnId);
        const base = { player: p, team, opp, game };
        if (status === "out" || status === "questionable") {
          rejected.push({ ...base, reason: `listed ${status}` });
          return;
        }
        const offers = board && board[String(p.espnId)];
        if (!offers) {
          rejected.push({ ...base, reason: "no DraftKings rungs posted yet" });
          return;
        }
        const graded = LADDER_MARKETS.flatMap((m) => (offers[m.id] ? gradeRungs(p, m, offers[m.id], season) : []));
        const ok = graded.filter((r) => r.ok);
        if (ok.length) {
          // Best play first: the market and rung that hold up best; on a tie, the better price.
          ok.sort((a, b) => b.quality - a.quality || a.american - b.american);
          legs.push({ ...ok[0], team, opp, game, status, alternatives: ok.length - 1 });
        } else {
          // The nearest miss, named: the in-band rung with the fewest gates failed.
          const inBand = graded.filter((r) => r.american >= PRICE_SHORT && r.american <= PRICE_LONG);
          const near = (inBand.length ? inBand : graded).sort((a, b) => a.fails.length - b.fails.length || b.quality - a.quality)[0];
          rejected.push({ ...base, reason: near ? `${near.at}+ ${near.market.label}: ${near.fails[0]}` : "no rung in the ladder range" , rung: near || null });
        }
      });
    });
  });
  legs.sort((a, b) => b.quality - a.quality);
  return { legs, rejected };
}

// Strongest legs first until the ticket reaches the target, at most two from
// one game and five in all.
export function assembleLadder(legs, targetAmerican) {
  const target = toDecimal(targetAmerican);
  const chosen = [];
  const perGame = {};
  let dec = 1;
  for (const leg of legs) {
    if (chosen.length >= MAX_LEGS || dec >= target) break;
    const g = leg.game.eventId;
    if ((perGame[g] || 0) >= MAX_PER_GAME) continue;
    chosen.push(leg);
    perGame[g] = (perGame[g] || 0) + 1;
    dec *= toDecimal(leg.american);
  }
  const sameGame = Object.values(perGame).some((n) => n > 1);
  return {
    legs: chosen,
    american: chosen.length ? toAmerican(dec) : null,
    reached: dec >= target,
    sameGame,
    bench: legs.filter((l) => !chosen.includes(l)),
  };
}
