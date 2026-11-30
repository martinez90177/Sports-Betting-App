// The NFL stress test: the same question as the NBA one (lib/stressTest.js),
// asked of football's bad days. An NFL over rarely loses to a cold shooter; it
// loses to volume that never came, to a game script that took the ball away
// from his side of the offence, or to an offence that never got going:
//
//   low-volume games   his bottom quarter of targets / carries / attempts lately
//   lost by 10+        trailing: backs lose carries, the game gets away early
//   won by 14+         the ball goes to the ground and the starters sit
//   17 or fewer points the offence stalled, whoever had the ball
//
// Same result shape as the NBA test, so one card renders both. Every game he
// played in the two seasons on the page is counted; the samples are small
// (a season is 17 games), so a test needs 5 games before it is graded.

import { cushion, STRESS_MIN_GAMES } from "./stressTest.js";

const LOW_VOLUME_WINDOW = 20;
const GATE = 0.75;

// What volume means for each market: the touches the yards come from.
const VOLUME = {
  recYds: { get: (g) => g.tgt || 0, word: "targets" },
  rec: { get: (g) => g.tgt || 0, word: "targets" },
  rushYds: { get: (g) => g.rushAtt || 0, word: "carries" },
  rushAtt: { get: (g) => g.rushAtt || 0, word: "carries" },
  scrim: { get: (g) => (g.rushAtt || 0) + (g.tgt || 0), word: "touches (carries + targets)" },
  passYds: { get: (g) => g.att || 0, word: "pass attempts" },
  passRushYds: { get: (g) => g.att || 0, word: "pass attempts" },
  comp: { get: (g) => g.att || 0, word: "pass attempts" },
  passAtt: { get: (g) => g.att || 0, word: "pass attempts" },
};

// Cushion sizes by market: how close counts as a sweat, and how far under his
// floor a safe rung sits.
const SCALE = {
  passYds: { near: 25, pad: 25 }, passRushYds: { near: 25, pad: 25 },
  rushYds: { near: 10, pad: 10 }, recYds: { near: 10, pad: 10 }, scrim: { near: 10, pad: 10 },
  rec: { near: 1, pad: 1 }, rushAtt: { near: 2, pad: 2 }, comp: { near: 2, pad: 2 }, passAtt: { near: 3, pad: 3 },
};

const RUSH_ONLY = new Set(["rushYds", "rushAtt"]);

export const NFL_STRESS_MARKETS = new Set(Object.keys(VOLUME));

function record(games, valueOf, line) {
  const hits = games.filter((g) => valueOf(g) > line).length;
  return { hits, n: games.length, rate: games.length ? hits / games.length : null };
}

function lowVolumeCutoff(games, vol) {
  const v = games.slice(-LOW_VOLUME_WINDOW).map(vol).sort((a, b) => a - b);
  if (v.length < 8) return null;
  return v[Math.floor(v.length * 0.25)];
}

// games: oldest first, both seasons. market: the app's NFL market id.
export function stressTestNFL(games, valueOf, line, market) {
  const volume = VOLUME[market];
  if (!volume || !Array.isArray(games) || !Number.isFinite(line)) return null;
  // A game in the log with none of this market's volume is one he left on the
  // first series or barely played: not a bad night for the prop, a different role.
  const played = games.filter((g) => volume.get(g) > 0);
  if (played.length < STRESS_MIN_GAMES) return null;

  const tests = [];
  const cutoff = lowVolumeCutoff(played, volume.get);
  if (cutoff != null) {
    tests.push({
      id: "lowVolume", label: "Low-volume games", detail: `${cutoff} or fewer ${volume.word}, his bottom quarter lately`,
      gate: GATE, ...record(played.filter((g) => volume.get(g) <= cutoff), valueOf, line),
    });
  }
  const scored = played.filter((g) => Number.isFinite(g.teamScore) && Number.isFinite(g.oppScore));
  const margin = (g) => g.teamScore - g.oppScore;
  tests.push({
    id: "trailing", label: "Lost by 10 or more", detail: "Chasing the game from behind",
    gate: GATE, ...record(scored.filter((g) => margin(g) <= -10), valueOf, line),
  });
  // Not for rushing: a big lead hands a back more carries, not fewer (backtest:
  // with it, rushing rungs that passed did no better than ones that failed).
  if (!RUSH_ONLY.has(market)) {
    tests.push({
      id: "blowoutWin", label: "Won by 14 or more", detail: "Running the clock out with a lead",
      gate: GATE, ...record(scored.filter((g) => margin(g) >= 14), valueOf, line),
    });
  }
  tests.push({
    id: "lowScoring", label: "Offence stalled", detail: "His team scored 17 or fewer",
    gate: GATE, ...record(scored.filter((g) => g.teamScore <= 17), valueOf, line),
  });

  tests.forEach((t) => { t.status = t.n < STRESS_MIN_GAMES ? "untested" : t.rate >= t.gate ? "pass" : "fail"; });
  const failed = tests.filter((t) => t.status === "fail");
  const untested = tests.filter((t) => t.status === "untested");
  const verdict = failed.length ? "fail" : untested.length === tests.length ? "untested" : "pass";

  return {
    sport: "nfl", all: record(played, valueOf, line), tests, failed, untested, verdict, line,
    cushion: cushion(played, valueOf, line, SCALE[market] || {}),
  };
}
