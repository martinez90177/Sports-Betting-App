import React, { useMemo, useState } from "react";
import PlayerAvatar from "./PlayerAvatar.jsx";
import { seasonLabel } from "./LogScope.jsx";
import {
  NBA_GROUPS, NBA_MISMATCH_STATS, pickDefenseSeason, buildNbaDefense, softSpots, playersToLook, MIN_GAMES_CURRENT, RECENT_GAMES,
} from "./lib/nbaMismatch.js";
import { whenHeSits } from "./lib/whenHeSits.js";
import useIsNarrow from "./lib/useIsNarrow.js";

// The NBA's Mismatches page.
//
// Defences are graded on the season the page names. Until the new season has
// ten games for nearly every team that is last season, and the banner, every
// card and the league table say so -- a 2025-26 rank must never be read as this
// season's. The label changes by itself when the grade does.
//
// Laid out phone-first: one column of short rows, every number in a pill or a
// right-hand column so nothing wraps into a second ragged line.

const ET = { timeZone: "America/New_York" };
const dayKey = (iso) => new Date(iso).toLocaleDateString("en-CA", ET);
const dayLabel = (iso) => new Date(iso).toLocaleDateString("en-US", { ...ET, weekday: "short", month: "short", day: "numeric" });
const timeLabel = (iso) => new Date(iso).toLocaleTimeString("en-US", { ...ET, hour: "numeric", minute: "2-digit" });
const signed = (n) => {
  const t = Math.abs(n).toFixed(1);
  return t === "0.0" ? "0.0" : `${n >= 0 ? "+" : "−"}${t}`;
};
const f1 = (v) => v.toFixed(1);
const f0 = (v) => Math.round(v);
const GROUP_WORD = { G: "guards", F: "forwards", C: "centres" };

const card = { background: "var(--surface-1)", border: "1px solid var(--line)", borderRadius: 12, padding: 16, minWidth: 0 };
const eyebrow = { fontSize: 11, fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--dim)" };
const chip = (on) => ({
  padding: "7px 13px", borderRadius: 999, cursor: "pointer", fontSize: 12.5, fontFamily: "inherit", whiteSpace: "nowrap",
  border: "1px solid var(--line)", background: on ? "var(--surface-2)" : "transparent",
  color: on ? "var(--text)" : "var(--text-2)", fontWeight: on ? 700 : 500,
});
const plainBtn = { display: "flex", alignItems: "center", gap: 10, width: "100%", background: "none", border: 0, padding: 0, color: "inherit", font: "inherit", cursor: "pointer", textAlign: "left" };

// Rank 30 is the softest defence; the pill is tinted the way a bettor reads it.
function RankPill({ r }) {
  const soft = r.rank > r.of - 8;
  const tough = r.rank <= 8;
  const color = soft ? "var(--pos)" : tough ? "var(--neg)" : "var(--text)";
  return (
    <span style={{ display: "inline-flex", alignItems: "baseline", gap: 3, padding: "4px 9px", borderRadius: 8, border: `1px solid ${color}`, color, fontWeight: 700, fontSize: 14, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
      #{r.rank}<span style={{ fontSize: 10.5, fontWeight: 500, opacity: 0.8 }}>/{r.of}</span>
    </span>
  );
}

// The defence's last few games beside its season rank.
function recentLine(r) {
  if (!r) return null;
  if (r.rank <= Math.ceil(r.of / 2)) return { text: `Tightened up: #${r.rank} of ${r.of} over the last ${RECENT_GAMES}`, color: "var(--neg)" };
  if (r.rank > r.of - 8) return { text: `Still soft: #${r.rank} of ${r.of} over the last ${RECENT_GAMES}`, color: "var(--pos)" };
  return { text: `#${r.rank} of ${r.of} over the last ${RECENT_GAMES}`, color: "var(--text-2)" };
}

function Side({ attack, defend, spots, picks, label, logoFor, onOpenPlayer, recent }) {
  return (
    <div style={{ flex: "1 1 300px", minWidth: 0, display: "grid", gap: 10, alignContent: "start" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <img src={logoFor(attack)} alt="" width={22} height={22} />
        <span style={{ fontSize: 14, fontWeight: 700 }}>{attack} offense</span>
        <span style={{ fontSize: 12.5, color: "var(--text-2)" }}>vs {defend} defense</span>
      </div>
      {spots.length === 0 ? (
        <div style={{ fontSize: 12.5, color: "var(--dim)", lineHeight: 1.45 }}>
          No soft spot: nothing in {defend}&apos;s {label} defense ranks in the league&apos;s softest eight by a real margin.
        </div>
      ) : (
        <>
          <div style={{ display: "grid" }}>
            {spots.map((s, i) => {
              const note = recent ? recentLine(recent.ranks[defend]?.[s.group.id]?.[s.stat.id]) : null;
              return (
                <div key={s.group.id + s.stat.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderTop: i ? "1px solid var(--line)" : 0 }}>
                  <div style={{ flex: 1, minWidth: 0, display: "grid", gap: 2 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 600 }}>{s.group.label} · {s.stat.label}</span>
                    <span style={{ fontSize: 12, color: "var(--text-2)" }}>
                      {signed(s.delta)} a player over their usual
                    </span>
                    {note && <span style={{ fontSize: 11.5, fontWeight: 600, color: note.color }}>{note.text}</span>}
                  </div>
                  <RankPill r={s} />
                </div>
              );
            })}
          </div>
          {picks.length > 0 && (
            <div style={{ display: "grid", gap: 6 }}>
              <span style={eyebrow}>Players to look at</span>
              {picks.map((x) => (
                <button key={x.player.id + x.spot.stat.id} type="button" onClick={() => onOpenPlayer(x.player, x.spot.stat.market)}
                  style={{ ...plainBtn, background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: 10, padding: "9px 11px" }}>
                  <PlayerAvatar name={x.player.name} alt={x.player.name} sport="nba" team={x.player.team} espnId={x.player.espnId} status={x.status} size={32} surface="var(--surface-2)" />
                  <span style={{ flex: 1, minWidth: 0, display: "grid", gap: 1 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.player.name}</span>
                    <span style={{ fontSize: 11.5, color: "var(--text-2)" }}>{x.spot.stat.label} · last 10: {f1(x.l10)}</span>
                  </span>
                  <span style={{ display: "grid", justifyItems: "end", gap: 1 }}>
                    <span style={{ fontSize: 17, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{f1(x.avg)}</span>
                    <span style={{ fontSize: 10.5, color: "var(--dim)" }}>a game · {x.games} g</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Who gains when a leading scorer is out tonight: each rotation teammate's
// points this season with him and without him, the rest on one line under it.
function Shift({ label, w, wo }) {
  return <span style={{ whiteSpace: "nowrap" }}>{label} {f0(w)}→{f0(wo)}</span>;
}
function WhenHeSits({ entries, onOpenPlayer, statusFor }) {
  if (!entries.length) return null;
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {entries.map((e) => (
        <div key={e.sat.id} style={{ background: "var(--surface-2)", border: "1px solid var(--line)", borderRadius: 10, padding: "11px 12px", display: "grid", gap: 4 }}>
          <span style={eyebrow}>When he sits</span>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <PlayerAvatar name={e.sat.name} alt={e.sat.name} sport="nba" team={e.sat.team} espnId={e.sat.espnId} status="out" size={28} surface="var(--surface-2)" />
            <span style={{ display: "grid", minWidth: 0 }}>
              <b style={{ fontSize: 13.5 }}>{e.sat.name} is out</b>
              <span style={{ fontSize: 11.5, color: "var(--text-2)" }}>{f1(e.ppg)} pts a game · {e.team} has played {e.missed} without him</span>
            </span>
          </div>
          <div style={{ display: "grid" }}>
            {e.rows.map((r) => {
              const d = r.without.pts - r.with.pts;
              const color = d >= 1 ? "var(--pos)" : d <= -1 ? "var(--neg)" : "var(--text)";
              return (
                <button key={r.player.id} type="button" onClick={() => onOpenPlayer(r.player, "pts")}
                  style={{ ...plainBtn, borderTop: "1px solid var(--line)", padding: "8px 0" }}>
                  <PlayerAvatar name={r.player.name} alt={r.player.name} sport="nba" team={r.player.team} espnId={r.player.espnId} status={statusFor(r.player.espnId)} size={26} surface="var(--surface-2)" />
                  <span style={{ flex: 1, minWidth: 0, display: "grid", gap: 2 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.player.name}</span>
                    <span style={{ fontSize: 11.5, color: "var(--text-2)", display: "flex", flexWrap: "wrap", gap: "0 10px" }}>
                      <Shift label="Min" w={r.with.min} wo={r.without.min} />
                      <Shift label="Shots" w={r.with.fga} wo={r.without.fga} />
                      <Shift label="PRA" w={r.with.pra} wo={r.without.pra} />
                    </span>
                  </span>
                  <span style={{ display: "grid", justifyItems: "end", gap: 1 }}>
                    <span style={{ fontSize: 15, fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                      <span style={{ color: "var(--text-2)", fontWeight: 500 }}>{f1(r.with.pts)} →</span> <span style={{ color }}>{f1(r.without.pts)}</span>
                    </span>
                    <span style={{ fontSize: 10.5, color: "var(--dim)" }}>pts · {r.with.n} with / {r.without.n} without</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// One plain sentence over the whole slate: the softest spot tonight and how
// many games have any.
function slateSummary(dayGames, defense) {
  let best = null;
  let withSpot = 0;
  dayGames.forEach((g) => {
    const sides = [[g.teamA.abbr, g.teamB.abbr], [g.teamB.abbr, g.teamA.abbr]];
    let any = false;
    sides.forEach(([attack, defend]) => {
      const s = softSpots(defense, defend, 1)[0];
      if (!s) return;
      any = true;
      if (!best || s.rank > best.rank || (s.rank === best.rank && s.delta > best.delta)) best = { ...s, attack, defend };
    });
    if (any) withSpot += 1;
  });
  if (!best) return null;
  return `Softest spot on the slate: ${best.defend} against ${GROUP_WORD[best.group.id]} on ${best.stat.label}, #${best.rank} of ${best.of}, ${signed(best.delta)} a player over their usual. That's ${best.attack}'s ${GROUP_WORD[best.group.id]} tonight. ${withSpot} of ${dayGames.length} games have at least one soft spot.`;
}

export default function NBAMismatchPage({ players, games, season: currentSeason, statusFor, logoFor, onOpenProp, dataVersion }) {
  const narrow = useIsNarrow(640);
  const [day, setDay] = useState(null);
  const [statId, setStatId] = useState("pts");

  const pick = useMemo(() => pickDefenseSeason(players, currentSeason), [players, currentSeason, dataVersion]);
  const defense = useMemo(
    () => buildNbaDefense(players, pick.season, pick.isCurrent ? MIN_GAMES_CURRENT : undefined),
    [players, pick.season, pick.isCurrent, dataVersion]
  );
  // Only for a season in progress: a finished season's last five says nothing about tonight.
  const recent = useMemo(
    () => (pick.isCurrent ? buildNbaDefense(players, pick.season, MIN_GAMES_CURRENT, { lastN: RECENT_GAMES }) : null),
    [players, pick.season, pick.isCurrent, dataVersion]
  );
  const label = seasonLabel(pick.season, "nba");

  const days = useMemo(() => {
    const out = [];
    (games || []).forEach((g) => { const k = dayKey(g.date); if (!out.some((d) => d.key === k)) out.push({ key: k, iso: g.date }); });
    return out;
  }, [games]);
  const activeDay = day && days.some((d) => d.key === day) ? day : days[0]?.key;
  const dayGames = (games || []).filter((g) => dayKey(g.date) === activeDay);
  const stat = NBA_MISMATCH_STATS.find((s) => s.id === statId);
  const ready = defense.players > 0;
  const teams = useMemo(() => Object.keys(defense.ranks).sort(), [defense]);
  const summary = ready ? slateSummary(dayGames, defense) : null;
  const cellPad = narrow ? "8px 8px" : "9px 14px";

  return (
    <div style={{ maxWidth: 1180, margin: "0 auto", padding: narrow ? "16px 12px 90px" : "20px 16px 80px", display: "grid", gap: 14 }}>
      <div style={{ display: "grid", gap: 6 }}>
        <span style={eyebrow}>NBA · {label} defense by position{pick.isCurrent ? "" : " · last season"}</span>
        <h1 style={{ fontSize: narrow ? 26 : 30, lineHeight: 1.15, margin: 0 }}>Tonight&apos;s softest matchups</h1>
        <p style={{ fontSize: 13.5, color: "var(--text-2)", lineHeight: 1.5, margin: 0 }}>
          {pick.isCurrent
            ? `Each defense is ranked by how far the guards, forwards and centres who faced it finished above their own ${label} average. #30 is the softest.`
            : `These are the ${label} rankings, not this season's. The page re-ranks on the new season once nearly every team has played 10 games. Rosters have turned over since, so read a soft spot as a lead to check, not a verdict.`}
        </p>
        {summary && <p style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.5, margin: "4px 0 0" }}>{summary}</p>}
      </div>

      {!ready ? (
        <div style={{ ...card, color: "var(--text-2)", fontSize: 13 }}>Game logs are still loading. The rankings appear as soon as they do.</div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 2, scrollbarWidth: "none" }}>
            {days.length === 0 && <span style={{ fontSize: 13, color: "var(--text-2)" }}>No games on the NBA schedule we can read yet.</span>}
            {days.map((d) => (
              <button key={d.key} type="button" style={chip(d.key === activeDay)} onClick={() => setDay(d.key)}>{dayLabel(d.iso)}</button>
            ))}
          </div>

          <div style={{ display: "grid", gap: 14 }}>
            {dayGames.map((g) => {
              const away = g.teamA.abbr;
              const home = g.teamB.abbr;
              const awaySpots = softSpots(defense, home);
              const homeSpots = softSpots(defense, away);
              const sits = [away, home].flatMap((t) => whenHeSits(players, t, pick.season, statusFor).map((x) => ({ ...x, team: t })));
              return (
                <div key={g.id} style={{ ...card, display: "grid", gap: 14, padding: narrow ? 14 : 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <img src={logoFor(away)} alt="" width={26} height={26} />
                    <b style={{ fontSize: 15 }}>{narrow ? away : g.teamA.label}</b>
                    <span style={{ color: "var(--dim)", fontSize: 13 }}>@</span>
                    <img src={logoFor(home)} alt="" width={26} height={26} />
                    <b style={{ fontSize: 15 }}>{narrow ? home : g.teamB.label}</b>
                    <span style={{ marginLeft: "auto", fontSize: 12.5, color: "var(--text-2)", whiteSpace: "nowrap" }}>{timeLabel(g.date)} ET</span>
                  </div>
                  <div style={{ display: "flex", gap: narrow ? 0 : 28, flexWrap: "wrap", rowGap: 14 }}>
                    <Side attack={away} defend={home} spots={awaySpots} label={label} logoFor={logoFor} recent={recent}
                      picks={playersToLook(players, away, awaySpots, pick.season, statusFor, 2, 3, pick.isCurrent ? MIN_GAMES_CURRENT : undefined)} onOpenPlayer={onOpenProp} />
                    {narrow && <div style={{ flexBasis: "100%", height: 1, background: "var(--line)" }} />}
                    <Side attack={home} defend={away} spots={homeSpots} label={label} logoFor={logoFor} recent={recent}
                      picks={playersToLook(players, home, homeSpots, pick.season, statusFor, 2, 3, pick.isCurrent ? MIN_GAMES_CURRENT : undefined)} onOpenPlayer={onOpenProp} />
                  </div>
                  <WhenHeSits statusFor={statusFor} onOpenPlayer={onOpenProp} entries={sits} />
                </div>
              );
            })}
          </div>

          <div style={{ display: "grid", gap: 6, marginTop: 14 }}>
            <h2 style={{ fontSize: 19, margin: 0 }}>Every defense, by position</h2>
            <span style={{ fontSize: 12.5, color: "var(--text-2)", lineHeight: 1.45 }}>
              {label} season. #30 is the softest; green is the softest eight by a real margin.{recent ? ` The small line is the rank over each defense's last ${RECENT_GAMES} games.` : ""}
            </span>
          </div>
          <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 2, scrollbarWidth: "none" }}>
            {NBA_MISMATCH_STATS.map((s) => (
              <button key={s.id} type="button" style={chip(s.id === statId)} onClick={() => setStatId(s.id)}>{s.label}</button>
            ))}
          </div>
          <div style={{ ...card, padding: 0, overflow: "hidden" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, tableLayout: "fixed" }}>
              <thead>
                <tr style={{ textAlign: "left" }}>
                  <th style={{ ...eyebrow, padding: cellPad, width: narrow ? 70 : 140 }}>Defense</th>
                  {NBA_GROUPS.map((grp) => <th key={grp.id} style={{ ...eyebrow, padding: cellPad }}>{grp.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {teams.map((t) => (
                  <tr key={t} style={{ borderTop: "1px solid var(--line)" }}>
                    <td style={{ padding: cellPad }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                        <img src={logoFor(t)} alt="" width={18} height={18} />{t}
                      </span>
                    </td>
                    {NBA_GROUPS.map((grp) => {
                      const r = defense.ranks[t]?.[grp.id]?.[stat.id];
                      const soft = r && r.rank > r.of - 8 && r.delta >= stat.gap;
                      const rr = recent && recent.ranks[t]?.[grp.id]?.[stat.id];
                      return (
                        <td key={grp.id} style={{ padding: cellPad, fontVariantNumeric: "tabular-nums" }}>
                          {r ? (
                            <span style={{ display: "grid", gap: 1 }}>
                              <span style={{ fontWeight: soft ? 800 : 500, color: soft ? "var(--pos)" : "var(--text)" }}>
                                #{r.rank} <span style={{ fontSize: 11.5, fontWeight: 500, color: "var(--text-2)" }}>{signed(r.delta)}</span>
                              </span>
                              {rr && <span style={{ fontSize: 11, color: "var(--dim)" }}>L{RECENT_GAMES} #{rr.rank}</span>}
                            </span>
                          ) : <span style={{ color: "var(--dim)" }}>—</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
