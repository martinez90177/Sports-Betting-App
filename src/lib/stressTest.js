// The stress test: how often an over cleared on the nights that usually sink
// one. A hit rate says how often a line cleared on average; this says whether
// it still clears when the player shoots badly, gets fewer shots than usual,
// or the game is a blowout -- the three ways most NBA overs lose.
//
// Counted over every game he played in the two seasons on the page, with no
// minutes filter: a minutes filter quietly removes the bad nights, which are
// the nights this exists to look at.
//
// Gates (what share must still clear to pass) were set from a backtest of
// real misses and are shown on screen, so the reader can judge them too.

export const STRESS_MIN_GAMES = 5;

const COLD_FG = 1 / 3;
const COLD_MIN_FGA = 5;
const BLOWOUT_MARGIN = 20;
const LOW_SHOT_WINDOW = 30;

function record(games, valueOf, line) {
  const hits = games.filter((g) => valueOf(g) > line).length;
  return { hits, n: games.length, rate: games.length ? hits / games.length : null };
}

function grade(rec, gate) {
  if (gate == null) return rec.n ? "info" : "untested";
  if (rec.n < STRESS_MIN_GAMES) return "untested";
  return rec.rate >= gate ? "pass" : "fail";
}

// The shot count that marks his bottom quarter, from his last 30 games.
export function lowShotCutoff(games) {
  const fgas = games.slice(-LOW_SHOT_WINDOW).map((g) => g.fga).filter(Number.isFinite).sort((a, b) => a - b);
  if (fgas.length < 8) return null;
  return fgas[Math.floor(fgas.length * 0.25)];
}

// games: oldest first, both seasons. valueOf(g) -> the market's number.
// ctx: the team's closing-line context by game day (fav / b2b), or null.
export function stressTest(games, valueOf, line, ctx = null) {
  if (!Array.isArray(games) || !Number.isFinite(line)) return null;
  const played = games.filter((g) => (g.minutes || 0) > 0);
  if (played.length < STRESS_MIN_GAMES) return null;

  const cutoff = lowShotCutoff(played);
  const tests = [];

  const cold = played.filter((g) => g.fga >= COLD_MIN_FGA && g.fgm / g.fga <= COLD_FG + 1e-9);
  tests.push({
    id: "cold", label: "Cold shooting nights", detail: "Made a third of his shots or fewer",
    gate: 0.7, ...record(cold, valueOf, line),
  });

  if (cutoff != null) {
    const low = played.filter((g) => g.fga <= cutoff);
    tests.push({
      id: "lowShots", label: "Low-shot nights", detail: `${cutoff} or fewer shots, his bottom quarter lately`,
      gate: 0.8, ...record(low, valueOf, line),
    });
  }

  const scored = played.filter((g) => Number.isFinite(g.teamScore) && Number.isFinite(g.oppScore));
  const blow = scored.filter((g) => Math.abs(g.teamScore - g.oppScore) >= BLOWOUT_MARGIN);
  tests.push({
    id: "blowout", label: "Blowouts", detail: `Decided by ${BLOWOUT_MARGIN}+ points, won or lost`,
    gate: 0.8, ...record(blow, valueOf, line),
  });

  // Context only, no gate: this season's closing line is the only one on record.
  if (ctx && ctx.byDay) {
    const dog = played.filter((g) => ctx.byDay[g.date] && ctx.byDay[g.date].fav === false);
    tests.push({ id: "dog", label: "As the underdog", detail: "This season, by the closing line", gate: null, ...record(dog, valueOf, line) });
    const b2b = played.filter((g) => ctx.byDay[g.date] && ctx.byDay[g.date].b2b);
    tests.push({ id: "b2b", label: "Second night of a back-to-back", detail: "This season", gate: null, ...record(b2b, valueOf, line) });
  }

  tests.forEach((t) => { t.status = grade(t, t.gate); });
  const gated = tests.filter((t) => t.gate != null);
  const failed = gated.filter((t) => t.status === "fail");
  const untested = gated.filter((t) => t.status === "untested");
  const verdict = failed.length ? "fail" : untested.length === gated.length ? "untested" : "pass";

  return { all: record(played, valueOf, line), tests, failed, untested, verdict, line, cushion: cushion(played, valueOf, line) };
}

// Floor and cushion over his last 10: the worst nights, how many finished
// within two of the line either way (sweats), the typical margin, and a rung
// sized about three under the floor -- the size that has held up on slips.
const NEAR = 2;
export function cushion(played, valueOf, line, { near = NEAR, pad = 3 } = {}) {
  const last = played.slice(-10).map(valueOf).filter(Number.isFinite);
  if (last.length < 5) return null;
  const sorted = last.slice().sort((a, b) => a - b);
  const margins = last.map((v) => v - line).sort((a, b) => a - b);
  const mid = margins.length / 2;
  const median = margins.length % 2 ? margins[Math.floor(mid)] : (margins[mid - 1] + margins[mid]) / 2;
  const rung = Math.floor(sorted[0] - pad) - 0.5;
  return {
    n: last.length, floor: sorted[0], second: sorted[1],
    near: last.filter((v) => Math.abs(v - line) <= near).length,
    nearWidth: near, pad,
    median, rung: rung > 0 ? rung : null,
  };
}
