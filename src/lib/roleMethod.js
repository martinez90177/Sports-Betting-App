// Alex's alt-line method (taught 2026-12-03), as the NBA ladder's sample.
//
// A player is read by how he will be used TONIGHT, then against this opponent:
//
//   1. His games with his current team, last season and this one.
//   2. Teammates: a key teammate listed out tonight -> only games without him
//      (his usage moves to someone). A key teammate who plays tonight -> only
//      games with him (Mitchell with Harden). Each is applied only while the
//      sample stays big enough to read, and the page says when it was not.
//      Stars who have since LEFT the team count too: games with them were a
//      different role (Johnson with Trae Young; Reaves with Luka and LeBron).
//   3. Role floors from THIS season: his lowest minutes, shots and plays used,
//      a touch below to be safe, ignoring games he barely played (a foul-out
//      or an early exit: minutes under 70% of his usual). Minutes
//      have no ceiling (overtime). Every game under a floor is set aside: the
//      record is "when he gets his usual role".
//   4. Venue: the same sample at tonight's home/away.
//   5. Opponent: the sample against defenses ranked near tonight's at his
//      position in this market (a band around the rank, as Alex builds it).
//
// What the floors remove is not thrown away: those games are the nights the
// role did not show up, counted beside the leg, and the stress test
// (lib/stressTest) still runs on every game for the same reason.
//
// "Plays used" stands in for usage %: shots + 0.44 x free-throw attempts +
// turnovers. Usage % needs the team's totals, which the player log lacks; this
// is its numerator and tracks it closely for one player across games.

const KEY_MINUTES = 24;     // a teammate whose absence moves usage
const WITH_MINUTES = 30;    // a teammate whose presence shapes the role
const MIN_SAMPLE_OUT = 10;  // keep a without-filter only if this many games remain
const MIN_SAMPLE_WITH = 20; // with-filters cost more games, so they need more left
const BAND = 7;             // opponent band: tonight's rank +/- 7

export const plays = (g) => (g.fga || 0) + 0.44 * (g.fta || 0) + (g.tov || 0);
const played = (g) => (g.minutes || 0) > 0;
const real = (g) => g.seasonType !== "pre" && played(g);
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

// A game he barely played -- a foul-out, an injury exit, a blowout benching --
// says nothing about his role and is left out of the floors. Judged on
// minutes alone: a full-minutes night with few shots IS his role going wrong,
// and skipping it would hide exactly the miss the floors exist to show
// (Jalen Johnson, Nov 22: 30 minutes, 10 shots, 23 PRA).
function cutShort(games) {
  const m = games.map((g) => g.minutes).sort((a, b) => a - b);
  if (m.length < 5) return () => false;
  const median = m[Math.floor(m.length / 2)];
  return (g) => g.minutes < 0.7 * median;
}
const lowest = (vals) => (vals.length ? Math.min(...vals) : null);

// players: every player in the pool, with games (eventId, minutes, team, ...).
export function roleContext({ player, team, players, statusFor, season }) {
  const mine = (player.games || []).filter((g) => real(g) && (!g.team || g.team === team));
  const thisSeason = (gs) => gs.filter((g) => g.season === season);

  // Teammates who matter, read off their own logs for this team.
  const mates = players
    .filter((q) => q.team === team && q.espnId !== player.espnId)
    .map((q) => {
      const gs = thisSeason((q.games || []).filter((g) => real(g) && (!g.team || g.team === team)));
      return { q, mpg: avg(gs.map((g) => g.minutes)), n: gs.length, ids: new Set((q.games || []).filter(played).map((g) => String(g.eventId))) };
    })
    .filter((m) => m.n >= 5 && m.mpg >= KEY_MINUTES)
    .sort((a, b) => b.mpg - a.mpg);

  let base = mine;
  const without = [];
  const departed = [];
  const withs = [];
  const notes = [];
  // Key players who have left this team since: games with them come out.
  const gone = players
    .filter((q) => q.team !== team && q.espnId !== player.espnId)
    .map((q) => {
      const here = (q.games || []).filter((g) => real(g) && g.team === team);
      return { q, n: here.length, mpg: avg(here.map((g) => g.minutes)), ids: new Set(here.map((g) => String(g.eventId))) };
    })
    .filter((m) => m.n >= 10 && m.mpg >= WITH_MINUTES)
    .sort((a, b) => b.mpg - a.mpg);
  gone.forEach((m) => {
    const next = base.filter((g) => !m.ids.has(String(g.eventId)));
    if (next.length === base.length) return;
    if (next.length >= MIN_SAMPLE_OUT) { base = next; departed.push(m.q.name); }
    else notes.push(`only ${next.length} games since ${m.q.name} left, so earlier games are counted too`);
  });
  mates.forEach((m) => {
    const st = statusFor(m.q.espnId);
    if (st === "out" || st === "doubtful") {
      const next = base.filter((g) => !m.ids.has(String(g.eventId)));
      if (next.length >= MIN_SAMPLE_OUT) { base = next; without.push(m.q.name); }
      else notes.push(`only ${next.length} games without ${m.q.name}, so those with him are counted too`);
    }
  });
  mates.forEach((m) => {
    const st = statusFor(m.q.espnId);
    if (st === "out" || st === "doubtful" || m.mpg < WITH_MINUTES) return;
    const next = base.filter((g) => m.ids.has(String(g.eventId)));
    if (next.length >= MIN_SAMPLE_WITH) { base = next; withs.push(m.q.name); }
    else if (next.length < base.length) notes.push(`with ${m.q.name}: only ${next.length} games, so not applied`);
  });

  // Floors from this season, in the teammate-adjusted games when there are enough.
  const raw = thisSeason(base).length >= 5 ? thisSeason(base) : thisSeason(mine);
  const short = cutShort(raw);
  const floorSrc = raw.filter((g) => !short(g));
  const lo = (f) => lowest(floorSrc.map(f));
  const lm = lo((g) => g.minutes);
  const lf = lo((g) => g.fga || 0);
  const lp = lo(plays);
  const floors = floorSrc.length >= 5 ? {
    minutes: lm == null ? null : Math.max(0, Math.floor(lm) - 1),
    fga: lf == null ? null : Math.max(0, Math.floor(lf) - 1),
    plays: lp == null ? null : Math.max(0, Math.floor(lp) - 1),
  } : null;
  const meets = (g) => !floors || (g.minutes >= floors.minutes && (g.fga || 0) >= floors.fga && plays(g) >= floors.plays);
  const sample = base.filter(meets);
  const removed = base.filter((g) => !meets(g));

  return { base, sample, removed, floors, without, withs, departed, notes };
}

// The leg's reading on one line: role-matched, venue, opponent band, removed.
// defRankOf(opp) -> { rank, of } for this market at his position, or null.
export function roleRecord(ctx, valueOf, line, { home, opp, defRankOf }) {
  const rec = (gs) => {
    const hits = gs.filter((g) => valueOf(g) > line).length;
    return { hits, n: gs.length, rate: gs.length ? hits / gs.length : null, low: gs.length ? Math.min(...gs.map(valueOf)) : null };
  };
  const role = rec(ctx.sample);
  const venue = rec(ctx.sample.filter((g) => !!g.home === !!home));
  let band = null;
  const tonight = defRankOf ? defRankOf(opp) : null;
  if (tonight && tonight.rank) {
    const lo = Math.max(1, tonight.rank - BAND);
    const hi = Math.min(tonight.of || 30, tonight.rank + BAND);
    const inBand = ctx.sample.filter((g) => {
      const r = defRankOf(g.opp);
      return r && r.rank >= lo && r.rank <= hi;
    });
    band = { ...rec(inBand), rank: tonight.rank, of: tonight.of || 30, lo, hi };
  }
  const removed = rec(ctx.removed);
  return { role, venue, band, removed };
}
