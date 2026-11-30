// When he sits: for a player listed out tonight, what his teammates did this
// season in the games he missed, beside the games he played. Counted from the
// logs alone -- a team game is any date one of its players logged, and the
// games he missed are the team's dates he has no line on.

const MIN_PLAYED = 3;     // he has to have been part of the team to be missed
const MIN_MISSED = 2;     // fewer is a one-night story
const MIN_MINUTES = 15;   // rotation teammates only
const TOP_SCORERS = 5;    // a twelfth man sitting moves nobody
const SHOW = 4;

const pra = (g) => g.pts + (g.oreb || 0) + (g.dreb || 0) + g.ast;

function avg(games) {
  const n = games.length;
  if (!n) return null;
  const m = (f) => games.reduce((a, g) => a + f(g), 0) / n;
  return { n, min: m((g) => g.minutes), pts: m((g) => g.pts), fga: m((g) => g.fga || 0), pra: m(pra) };
}

function seasonGames(p, team, season) {
  return (p.games || []).filter((g) => g.season === season && g.seasonType !== "post" && (g.minutes || 0) > 0 && (g.team || p.team) === team);
}

export function whenHeSits(players, team, season, statusFor) {
  const roster = (players || []).filter((p) => p.team === team);
  const logs = new Map(roster.map((p) => [p, seasonGames(p, team, season)]));
  const teamDates = new Set();
  logs.forEach((gs) => gs.forEach((g) => teamDates.add(g.date)));
  if (!teamDates.size) return [];

  const ppg = (p) => { const a = avg(logs.get(p)); return a ? a.pts : 0; };
  const scorers = roster.filter((p) => logs.get(p).length >= MIN_PLAYED).sort((a, b) => ppg(b) - ppg(a)).slice(0, TOP_SCORERS);

  const out = [];
  scorers.forEach((sat) => {
    if (statusFor(sat.espnId) !== "out") return;
    const his = new Set(logs.get(sat).map((g) => g.date));
    const first = [...his].sort()[0];
    // Only dates after he first played for this team: before that he was not missing, just not here.
    const missed = [...teamDates].filter((d) => !his.has(d) && d >= first);
    if (missed.length < MIN_MISSED) return;
    const missedSet = new Set(missed);
    const rows = roster
      .filter((p) => p !== sat && statusFor(p.espnId) !== "out")
      .map((p) => {
        const gs = logs.get(p);
        const w = avg(gs.filter((g) => his.has(g.date)));
        const wo = avg(gs.filter((g) => missedSet.has(g.date)));
        if (!w || !wo || wo.n < MIN_MISSED || w.min < MIN_MINUTES) return null;
        return { player: p, with: w, without: wo, gain: wo.pts - w.pts };
      })
      .filter(Boolean)
      .sort((a, b) => b.gain - a.gain)
      .slice(0, SHOW);
    if (rows.length) out.push({ sat, missed: missed.length, played: his.size, ppg: ppg(sat), rows });
  });
  return out;
}
