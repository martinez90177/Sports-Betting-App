// Why a pick lost, in a few words, from the box score it was graded on and the
// games before it. Every reason is a comparison with the player's own last ten
// -- fewer minutes than usual, fewer shots than usual, a cold night, a
// blowout -- or, when nothing stands out, says so. Nothing is guessed: a
// reason the log cannot support is left out.

const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r0 = (v) => Math.round(v);

function basketball(game, prior) {
  const out = [];
  const min = avg(prior.map((g) => g.minutes || 0));
  if (min && game.minutes < min * 0.5) out.push(`left early: ${r0(game.minutes)} min (usually ${r0(min)})`);
  else if (min && game.minutes < min * 0.8) out.push(`${r0(game.minutes)} min, under his usual ${r0(min)}`);
  const fga = avg(prior.map((g) => g.fga || 0));
  if (fga && Number.isFinite(game.fga) && game.fga <= fga * 0.75) out.push(`${game.fga} shots (usually ${r0(fga)})`);
  if (game.fga >= 5 && game.fgm / game.fga <= 0.35) out.push(`shot ${game.fgm} of ${game.fga}`);
  if (Number.isFinite(game.teamScore) && Number.isFinite(game.oppScore)) {
    const m = game.teamScore - game.oppScore;
    if (Math.abs(m) >= 20) out.push(m > 0 ? `blowout win by ${m}` : `blowout loss by ${-m}`);
  }
  return out;
}

const NFL_VOLUME = [
  { markets: ["recYds", "rec", "scrim"], key: "tgt", word: "targets" },
  { markets: ["rushYds", "rushAtt", "scrim"], key: "rushAtt", word: "carries" },
  { markets: ["passYds", "passAtt", "comp", "passTd", "passRushYds"], key: "att", word: "pass attempts" },
];
function football(game, prior, marketId) {
  const out = [];
  NFL_VOLUME.filter((v) => v.markets.includes(marketId)).forEach((v) => {
    const usual = avg(prior.map((g) => g[v.key] || 0));
    const got = game[v.key];
    if (usual && Number.isFinite(got) && got <= usual * 0.7) out.push(`${got} ${v.word} (usually ${r0(usual)})`);
  });
  return out;
}

// pick: { sport, marketId, line, direction }; games: the player's log; game: the graded one.
export function explainMiss(pick, games, game, value) {
  if (!pick || !game || !Number.isFinite(value) || !Number.isFinite(pick.line)) return null;
  const prior = (games || []).filter((g) => g.date < game.date && (g.minutes == null || g.minutes > 0)).slice(-10);
  const over = pick.direction !== "under";
  const by = Math.abs(value - pick.line);
  const reasons = [];
  if (prior.length >= 3) {
    if (pick.sport === "nba" || pick.sport === "wnba") reasons.push(...basketball(game, prior));
    else if (pick.sport === "nfl") reasons.push(...football(game, prior, pick.marketId));
  }
  const close = by <= 2 ? (over ? `missed by ${by % 1 ? by.toFixed(1) : by}` : `over by ${by % 1 ? by.toFixed(1) : by}`) : null;
  if (!reasons.length) reasons.push(prior.length >= 3 ? "usual minutes and volume: an off night" : "not enough earlier games to compare");
  return { close, reasons: reasons.slice(0, 3) };
}

export function missLine(why) {
  if (!why) return "";
  return [why.close, ...why.reasons].filter(Boolean).join(" · ");
}
