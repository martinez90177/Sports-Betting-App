// The markets the Board and Findings lead with.
//
// Both screens are shortlists, and a shortlist made of side markets reads as
// noise to someone who bets main markets: the NFL board led on a longest
// completion and a longest rush, Findings opened on a kicker's extra points,
// and the NBA board on double-doubles and stocks. Those stay on the Prop Feed,
// where the reader picks the market. The two shortlists keep the markets
// people actually build slips from.
//
// Baseball is left alone: its main props are 0.5 lines and this list was not
// written for it.

const MAIN = {
  nba: new Set(["pts", "reb", "ast", "pra", "pr", "pa", "ra", "3pm"]),
  wnba: new Set(["pts", "reb", "ast", "pra", "pr", "pa", "ra", "3pm"]),
  nfl: new Set(["passYds", "passTd", "passRushYds", "rushYds", "rec", "recYds", "scrim", "anytimeTd"]),
};

// 0.5 is a real line in only a few count markets: one passing touchdown is
// one of them. One reception or one rebound is the bottom of a ladder.
const HALF_POINT_OK = new Set(["passTd"]);

export function isMainMarketRow(sport, row) {
  const main = MAIN[sport];
  if (!main || !row) return true;
  if (!main.has(row.marketId)) return false;
  if (row.isBinary) return true;
  const line = Number(row.line);
  return !(Number.isFinite(line) && line <= 0.5 && !HALF_POINT_OK.has(row.marketId));
}
