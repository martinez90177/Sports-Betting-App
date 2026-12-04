// The ladder builder: tonight's safest alt-line overs, assembled into one
// ticket at a target price.
//
// Every rung is a real DraftKings milestone ("25+ points") with its posted
// price -- nothing here is priced from a hit rate. A rung becomes a leg only
// if the player is one of his team's leading options, is not listed out or
// questionable, and the rung clears every gate below on his own log:
//
// NBA reads each player the way Alex does (lib/roleMethod.js, 2026-12-03):
//
//   role        85%+ in his games with tonight's teammates in/out and his
//               usual role (this season's minutes, shot and plays floors), 15+
//               games; legs rank by it (Alex took Mitchell at 88%, 90%+ is good)
//   venue       80%+ of those at tonight's venue, when 8+
//   opponent    75%+ against defenses ranked near tonight's at his position, when 5+
//   recent      7 of the last 10, every game (a light check, not the screen)
//   stress test shown on the leg as a warning; it cuts a leg only when a test
//               is under 60% (Alex, Dec 4: the old gates left nothing most nights)
//   price       between -900 and -250: shorter is filler, longer is not a ladder leg
//
// Each player gets one leg, at the market and rung that holds up best; legs
// are added strongest first until the ticket reaches the target price, five
// legs at most. Fewer legs beats a weak one added for price.

import { stressTest } from "./stressTest.js";
import { roleContext, roleRecord } from "./roleMethod.js";
import { stressTestNFL } from "./stressTestNFL.js";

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
export function primaryPlayers(players, team, season, { statusFor } = {}) {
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
    // Tonight's leading options: a star listed out stays in the list (the
    // page names him), and the next man up takes his place among the three.
    .reduce((acc, x) => {
      const out = statusFor && ["out", "doubtful"].includes(statusFor(x.p.espnId));
      if (acc.active < PRIMARY_PER_TEAM) { acc.list.push(x.p); if (!out) acc.active += 1; }
      return acc;
    }, { list: [], active: 0 }).list;
}

// Each sport's rules. NBA: as above. NFL: QB1, RB1 and the top two
// pass-catchers by targets; 4 of the last 5, 7 of the last 8 and 80% of the
// season over 5+ games; the NFL stress test (lib/stressTestNFL) -- low-volume
// games, trailing big, winning big, a stalled offence; and a cushion: his
// middle game of the last 8 sits well clear of the rung. A season is 17
// games, so the windows are shorter than basketball's.
//
// ESPN's feed carries DraftKings' NFL rungs with no prices, so NFL is
// unpriced: no price band, each player's highest rung that clears every gate,
// and the ticket's price is read in the book's own app.
export const NBA_LADDER = {
  sport: "nba", priced: true, markets: LADDER_MARKETS, priceShort: PRICE_SHORT, priceLong: PRICE_LONG,
  recent: { n: 5, need: 0 }, mid: { n: 10, need: 7 }, seasonMin: SEASON_MIN_GAMES, seasonRate: null,
  // A rebuilt roster leaves a short role sample (Maxey after George and Oubre
  // left: 11 games); 10 to 14 games are read at 90%, 15+ at 85%.
  role: { need: 0.85, min: 15, smallMin: 10, smallNeed: 0.9, venueNeed: 0.8, venueMin: 8, bandNeed: 0.75, bandMin: 5 },
  stressVeto: 0.6,
  played: () => played,
  stress: (games, m, line) => stressTest(games, m.get, line, null),
  primary: (players, team, season, opts) => primaryPlayers(players, team, season, opts),
};

const NFL_VOL = {
  passYds: (g) => g.att || 0, passRushYds: (g) => g.att || 0, rushYds: (g) => g.rushAtt || 0,
  scrim: (g) => (g.rushAtt || 0) + (g.tgt || 0), recYds: (g) => g.tgt || 0, rec: (g) => g.tgt || 0,
};
// cushion: how far his middle game of the last 8 must clear the rung.
export const NFL_LADDER_MARKETS = [
  { id: "passYds", label: "Passing Yards", get: (g) => g.passYds, pos: ["QB"], cushion: 40 },
  { id: "passRushYds", label: "Pass + Rush Yards", get: (g) => g.passYds + g.rushYds, pos: ["QB"], cushion: 40 },
  { id: "rushYds", label: "Rushing Yards", get: (g) => g.rushYds, pos: ["QB", "RB"], cushion: 15 },
  { id: "scrim", label: "Rush + Rec Yards", get: (g) => g.rushYds + g.recYds, pos: ["RB"], cushion: 15 },
  { id: "recYds", label: "Receiving Yards", get: (g) => g.recYds, pos: ["RB", "WR", "TE"], cushion: 15 },
  { id: "rec", label: "Receptions", get: (g) => g.rec, pos: ["RB", "WR", "TE"], cushion: 1.5 },
];
const nflPerGame = (gs, f) => (gs.length ? gs.reduce((a, g) => a + f(g), 0) / gs.length : 0);
// QB1 by pass attempts (the depth chart's starter when it is known, so a
// benched or injured starter does not keep the slot), RB1 by carries, then the
// two most-targeted pass-catchers left. Four games this season at least.
export function nflPrimaryPlayers(players, team, season, { isStarter } = {}) {
  const rows = players.filter((p) => p.team === team).map((p) => {
    const gs = (p.games || []).filter((g) => g.season === season && regular(g));
    return gs.length >= 4 ? { p, att: nflPerGame(gs, (g) => g.att || 0), car: nflPerGame(gs, (g) => g.rushAtt || 0), tgt: nflPerGame(gs, (g) => g.tgt || 0) } : null;
  }).filter(Boolean);
  const pick = [];
  const qbs = rows.filter((r) => r.p.pos === "QB" && r.att >= 15);
  const qbStarters = isStarter ? qbs.filter((r) => isStarter(r.p.espnId)) : [];
  const qb = (qbStarters.length ? qbStarters : qbs).sort((a, b) => b.att - a.att)[0];
  if (qb) pick.push(qb.p);
  const rb = rows.filter((r) => r.p.pos === "RB" && r.car >= 8).sort((a, b) => b.car - a.car)[0];
  if (rb) pick.push(rb.p);
  rows.filter((r) => ["WR", "TE"].includes(r.p.pos) && r.tgt >= 4)
    .sort((a, b) => b.tgt - a.tgt).slice(0, 2).forEach((r) => pick.push(r.p));
  // A starter at quarterback with under four games this season: everyone's
  // record here came with another passer, so it does not carry over.
  if (isStarter) {
    const fresh = players.find((p) => p.team === team && p.pos === "QB" && isStarter(p.espnId) && !rows.some((r) => r.p === p));
    if (fresh) pick.newQb = fresh.name;
  }
  return pick;
}
export const NFL_LADDER = {
  sport: "nfl", priced: false, markets: NFL_LADDER_MARKETS, priceShort: -1300, priceLong: PRICE_LONG, legs: 4,
  recent: { n: 5, need: 4 }, mid: { n: 8, need: 7 }, seasonMin: 5, seasonRate: 0.8,
  played: (m) => (g) => NFL_VOL[m.id](g) > 0,
  stress: (games, m, line) => stressTestNFL(games, m.get, line, m.id),
  primary: nflPrimaryPlayers,
};

// Every rung DraftKings posts for one player and market, graded.
function gradeRungs(player, market, rungs, season, cfg, ctx) {
  const all = (player.games || []).filter(cfg.played(market));
  const seasonGames = all.filter((g) => g.season === season && regular(g));
  const vals = (gs) => gs.map(market.get);
  return rungs.map((r) => {
    const line = r.at - 0.5;
    const l5 = rec(vals(all.slice(-cfg.recent.n)), line);
    const l10 = rec(vals(all.slice(-cfg.mid.n)), line);
    const szn = rec(vals(seasonGames), line);
    // NBA: the stress test runs on his usual-role games, so it asks how the leg
    // loses when he gets his role (cold night, blowout), not re-counting the
    // short nights the floors already set aside (shown on the leg as removed).
    const stressGames = ctx && ctx.role && ctx.role.sample.length >= 15 ? ctx.role.sample : all;
    const stress = cfg.stress(stressGames, market, line);
    const fails = [];
    if (cfg.priced && r.american < cfg.priceShort) fails.push(`priced ${fmtAmerican(r.american)}, past ${cfg.priceShort}`);
    if (cfg.priced && r.american > cfg.priceLong) fails.push(`priced ${fmtAmerican(r.american)}, shorter than ladder legs`);
    if (l5.hits < cfg.recent.need) fails.push(`last ${cfg.recent.n}: ${l5.hits} of ${l5.n}`);
    if (l10.hits < cfg.mid.need) fails.push(`last ${cfg.mid.n}: ${l10.hits} of ${l10.n}`);
    if (szn.n < cfg.seasonMin) fails.push(`only ${szn.n} games this season`);
    else if (cfg.seasonRate != null && szn.rate < cfg.seasonRate) fails.push(`season: ${szn.hits} of ${szn.n}`);
    let role = null;
    if (cfg.role && ctx) {
      role = roleRecord(ctx.role, market.get, line, { home: ctx.home, opp: ctx.opp, defRankOf: ctx.defRankOf ? (o) => ctx.defRankOf(market.id, o, player.pos) : null });
      const R = cfg.role;
      if (role.role.n < (R.smallMin ?? R.min)) fails.push(`only ${role.role.n} games in his usual role`);
      else if (role.role.n < R.min && role.role.rate < R.smallNeed) fails.push(`usual role: ${role.role.hits} of ${role.role.n} (a short sample needs 90%)`);
      else if (role.role.rate < R.need) fails.push(`usual role: ${role.role.hits} of ${role.role.n}`);
      if (role.venue.n >= R.venueMin && role.venue.rate < R.venueNeed) fails.push(`${ctx.home ? "home" : "away"}: ${role.venue.hits} of ${role.venue.n}`);
      if (role.band && role.band.n >= R.bandMin && role.band.rate < R.bandNeed) fails.push(`vs defenses ranked #${role.band.lo}-${role.band.hi}: ${role.band.hits} of ${role.band.n}`);
    }
    let mid = null;
    if (market.cushion != null) {
      const v = vals(all.slice(-cfg.mid.n)).sort((a, b) => a - b);
      mid = v.length ? v[Math.floor((v.length - 1) / 2)] : null;
      if (mid != null && mid - line < market.cushion) fails.push(`middle game ${mid}, only ${Math.round((mid - line) * 10) / 10} over`);
      // With no price to say so, a rung under half his usual is filler.
      if (!cfg.priced && mid != null && line < mid / 2) fails.push(`filler: under half his middle game (${mid})`);
    }
    let warning = null;
    // The blowout check is about TONIGHT: past blowouts only matter when this
    // game could be one (Alex, Dec 4: PHI -1.5 with four starters in is no
    // blowout). Under 7 points it is ignored; 7 to 9.5, or a big favorite,
    // it is a warning (top options on big favorites still cash, see the
    // blowout study); a 10+ underdog is the case that sinks overs, and it can
    // cut the leg. No line posted: a warning, never a cut.
    const spread = ctx ? ctx.spread : null;
    const blowoutMode = !ctx || !cfg.role ? "gate"
      : spread == null ? "warn"
      : Math.abs(spread) < 7 ? "ignore"
      : spread >= 10 ? "gate" : "warn";
    const failedTests = stress ? stress.failed.filter((t) => !(t.id === "blowout" && blowoutMode === "ignore")) : [];
    if (stress && failedTests.length) {
      const t = failedTests.slice().sort((a, b) => a.rate - b.rate)[0];
      const msg = `${t.label.toLowerCase()}: ${t.hits} of ${t.n}`;
      // NBA: a warning to show, unless the test is bad enough to cut the leg.
      const softBlowout = t.id === "blowout" && blowoutMode === "warn";
      // In his usual role the floors already decide how few shots is too few;
      // a low-shot night inside that role is shown, not used to cut the leg.
      const softLowShots = t.id === "lowShots" && !!(ctx && cfg.role);
      if ((cfg.stressVeto != null && t.rate >= cfg.stressVeto) || softBlowout || softLowShots) warning = msg;
      else fails.push(msg);
    }
    const tested = stress ? stress.tests.filter((t) => t.gate != null && t.status !== "untested" && !(t.id === "blowout" && blowoutMode === "ignore")) : [];
    const weakest = tested.length ? Math.min(...tested.map((t) => t.rate)) : szn.rate;
    const quality = role && role.role.n
      ? 0.4 * role.role.rate + 0.1 * (role.venue.rate ?? role.role.rate) + 0.1 * (role.band && role.band.n ? role.band.rate : role.role.rate) + 0.4 * weakest
      : 0.35 * szn.rate + 0.25 * l10.rate + 0.4 * weakest;
    return {
      player, market, at: r.at, line, american: r.american, role, warning,
      l5, l10, season: szn, stress, weakest, quality, fails, ok: fails.length === 0,
      floor: Math.min(...vals(all.slice(-cfg.mid.n))),
    };
  });
}

// game: { id, eventId, away, home, date }; milestones: ESPN/DraftKings board for it.
// The markets that fit how he is used, read off his usual-role games: a
// Pts + Ast leg needs a real passer (5+ assists, or assists a quarter of the
// total), a Pts + Reb leg a real rebounder (5+). Points and PRA fit anyone.
// Alex, Dec 4: "he barely gets assists, yet you listed 25+ PA".
function marketFits(market, sample) {
  if (!sample || sample.length < 5) return true;
  const avg = (f) => sample.reduce((a, g) => a + f(g), 0) / sample.length;
  const ast = avg((g) => g.ast || 0);
  const reb = avg((g) => (g.oreb || 0) + (g.dreb || 0));
  const pts = avg((g) => g.pts || 0);
  if (market.id === "pa") return ast >= 5 || ast / Math.max(1, pts + ast) >= 0.25;
  if (market.id === "pr") return reb >= 5 || reb / Math.max(1, pts + reb) >= 0.25;
  return true;
}
// Ranked the way Alex looks: PRA first for high-usage players, then the
// two-stat combos, then points.
const MARKET_ORDER = { pra: 0, pr: 1, pa: 2, pts: 3 };

export function ladderCandidates({ players, games, milestonesByEvent, season, statusFor, isStarter, defRankOf, spreadFor, cfg = NBA_LADDER }) {
  const legs = [];
  const rejected = [];
  games.forEach((game) => {
    const board = milestonesByEvent[game.eventId];
    [game.away, game.home].forEach((team) => {
      const opp = team === game.away ? game.home : game.away;
      const primaries = cfg.primary(players, team, season, { isStarter, statusFor });
      primaries.forEach((p) => {
        const status = statusFor(p.espnId);
        const base = { player: p, team, opp, game };
        if (primaries.newQb && p.pos !== "QB") {
          rejected.push({ ...base, reason: `new starting QB (${primaries.newQb}): this record came with another passer` });
          return;
        }
        if (status === "out" || status === "doubtful" || status === "questionable") {
          rejected.push({ ...base, reason: `listed ${status}` });
          return;
        }
        const offers = board && board[String(p.espnId)];
        if (!offers) {
          rejected.push({ ...base, reason: "no DraftKings rungs posted yet" });
          return;
        }
        const ctx = cfg.role
          ? { role: roleContext({ player: p, team, players, statusFor, season }), home: team === game.home, opp, defRankOf, spread: spreadFor ? spreadFor(game.eventId, team) : null }
          : null;
        const graded = cfg.markets.filter((m) => !m.pos || m.pos.includes(p.pos))
          .filter((m) => !ctx || marketFits(m, ctx.role.sample))
          .flatMap((m) => (offers[m.id] ? gradeRungs(p, m, offers[m.id], season, cfg, ctx) : []));
        let ok = graded.filter((r) => r.ok);
        // Unpriced (NFL): each market's highest rung that clears every gate --
        // a lower one would be filler no book prices as a real leg.
        if (!cfg.priced) ok = ok.filter((r) => !ok.some((o) => o.market.id === r.market.id && o.at > r.at));
        if (ok.length) {
          // Best play first: the market and rung that hold up best; on a tie, the better price.
          // Unpriced (NFL): on a tie, the higher rung -- the most it can carry.
          ok.sort((a, b) => b.quality - a.quality || (cfg.priced ? a.american - b.american : b.at - a.at));
          legs.push({ ...ok[0], team, opp, game, status, ctx: ctx && ctx.role, alternatives: ok.length - 1 });
        } else {
          // The nearest miss, named: the in-band rung with the fewest gates failed.
          const inBand = cfg.priced ? graded.filter((r) => r.american >= cfg.priceShort && r.american <= cfg.priceLong) : graded;
          // Each market at its safest in-range rung, then the market closest to
          // passing (PRA first on a tie), with up to two reasons it missed.
          const pool = inBand.length ? inBand : graded;
          const safest = pool.filter((r) => !pool.some((o) => o.market.id === r.market.id && o.at < r.at));
          const near = safest.sort((a, b) => a.fails.length - b.fails.length
            || (MARKET_ORDER[a.market.id] ?? 9) - (MARKET_ORDER[b.market.id] ?? 9) || b.quality - a.quality)[0];
          let reason = near ? `${near.at}+ ${near.market.label}: ${near.fails.slice(0, 2).join("; ")}` : "no rung in the ladder range";
          // The safer rung below, when DraftKings prices it past the ladder's limit.
          if (near && cfg.priced) {
            const below = (offers[near.market.id] || []).filter((x) => x.at < near.at && x.american != null).sort((a, b) => b.at - a.at)[0];
            if (below && below.american < cfg.priceShort) reason += `; ${below.at}+ is ${fmtAmerican(below.american)}, past ${cfg.priceShort}`;
          }
          rejected.push({ ...base, reason, rung: near || null });
        }
      });
    });
  });
  legs.sort((a, b) => b.quality - a.quality);
  return { legs, rejected };
}

// Strongest legs first until the ticket reaches the target, at most two from
// one game and five in all.
export function assembleLadder(legs, targetAmerican, { maxPerGame = MAX_PER_GAME, priced = true, legCount = MAX_LEGS } = {}) {
  if (!priced) {
    // No prices: the strongest legs, up to legCount, two a game -- or, on a
    // one-game slate, at most three from either team, so both sides are in.
    const chosen = [];
    const perGame = {};
    const perTeam = {};
    for (const leg of legs) {
      if (chosen.length >= legCount) break;
      const g = leg.game.eventId;
      if ((perGame[g] || 0) >= maxPerGame || (perTeam[leg.team] || 0) >= 3) continue;
      chosen.push(leg);
      perGame[g] = (perGame[g] || 0) + 1;
      perTeam[leg.team] = (perTeam[leg.team] || 0) + 1;
    }
    return { legs: chosen, american: null, reached: false, priced: false, sameGame: Object.values(perGame).some((n) => n > 1), bench: legs.filter((l) => !chosen.includes(l)) };
  }
  const target = toDecimal(targetAmerican);
  const chosen = [];
  const perGame = {};
  let dec = 1;
  for (const leg of legs) {
    if (chosen.length >= MAX_LEGS || dec >= target) break;
    const g = leg.game.eventId;
    if ((perGame[g] || 0) >= maxPerGame) continue;
    chosen.push(leg);
    perGame[g] = (perGame[g] || 0) + 1;
    dec *= toDecimal(leg.american);
  }
  const sameGame = Object.values(perGame).some((n) => n > 1);
  return {
    legs: chosen, priced: true,
    american: chosen.length ? toAmerican(dec) : null,
    reached: dec >= target,
    sameGame,
    bench: legs.filter((l) => !chosen.includes(l)),
  };
}
