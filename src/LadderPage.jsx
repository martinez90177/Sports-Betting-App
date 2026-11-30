import React, { useEffect, useMemo, useState } from "react";
import PlayerAvatar from "./PlayerAvatar.jsx";
import useIsNarrow from "./lib/useIsNarrow.js";
import { fetchBookMilestones } from "./lib/espnProps.js";
import { ladderCandidates, assembleLadder, fmtAmerican, PRICE_SHORT, PRICE_LONG, MAX_LEGS } from "./lib/ladderBuilder.js";

// Tonight's ladder: the safest alt-line overs on the NBA slate, at real
// DraftKings prices, built into one ticket (lib/ladderBuilder.js).

const ET = { timeZone: "America/New_York" };
const dayKey = (iso) => new Date(iso).toLocaleDateString("en-CA", ET);
const dayLabel = (iso) => new Date(iso).toLocaleDateString("en-US", { ...ET, weekday: "long", month: "short", day: "numeric" });
const timeLabel = (iso) => new Date(iso).toLocaleTimeString("en-US", { ...ET, hour: "numeric", minute: "2-digit" });
const pct = (r) => `${Math.round(r * 100)}%`;
const eventIdOf = (m) => (m.id ? String(m.id).split("-").pop() : null);

const card = { background: "var(--surface-1)", border: "1px solid var(--line)", borderRadius: 12, minWidth: 0 };
const eyebrow = { fontSize: 11, fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--dim)" };
const chip = (on) => ({
  padding: "7px 13px", borderRadius: 999, cursor: "pointer", fontSize: 12.5, fontFamily: "inherit", whiteSpace: "nowrap",
  border: "1px solid var(--line)", background: on ? "var(--surface-2)" : "transparent",
  color: on ? "var(--text)" : "var(--text-2)", fontWeight: on ? 700 : 500,
});
const TARGETS = [-150, -125, 100, 150];

function Stat({ k, v, tone }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "baseline", gap: 5, padding: "3px 8px", borderRadius: 7, background: "var(--bg)", border: "1px solid var(--line)", whiteSpace: "nowrap", fontSize: 12.5 }}>
      <span style={{ fontSize: 11, color: "var(--dim)" }}>{k}</span>
      <b style={{ color: tone || "var(--text)", fontVariantNumeric: "tabular-nums" }}>{v}</b>
    </span>
  );
}

function Leg({ leg, n, logoFor, onOpen }) {
  const s = leg.stress;
  const weakest = s ? s.tests.filter((t) => t.gate != null && t.status !== "untested").sort((a, b) => a.rate - b.rate)[0] : null;
  return (
    <button type="button" onClick={() => onOpen(leg)}
      style={{ display: "flex", gap: 12, alignItems: "flex-start", width: "100%", textAlign: "left", background: "none", border: 0, borderTop: n ? "1px solid var(--line)" : 0, padding: "12px 0", color: "inherit", font: "inherit", cursor: "pointer" }}>
      <PlayerAvatar name={leg.player.name} alt={leg.player.name} sport="nba" team={leg.team} espnId={leg.player.espnId} status={leg.status} size={42} surface="var(--surface-1)" />
      <span style={{ flex: 1, minWidth: 0, display: "grid", gap: 5 }}>
        <span style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <span style={{ fontSize: 15.5, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{leg.player.name}</span>
          <span style={{ marginLeft: "auto", flex: "none", fontSize: 15, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{fmtAmerican(leg.american)}</span>
        </span>
        <b style={{ fontSize: 13.5, color: "var(--amber-ink)" }}>{leg.at}+ {leg.market.label}</b>
        <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--text-2)" }}>
          <img src={logoFor(leg.opp)} alt="" width={16} height={16} />
          <span style={{ whiteSpace: "nowrap" }}>{leg.team === leg.game.home ? "vs" : "@"} {leg.opp} · {timeLabel(leg.game.date)}</span>
        </span>
        <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Stat k="Last 10" v={`${leg.l10.hits}/${leg.l10.n}`} tone="var(--pos)" />
          <Stat k="Season" v={`${leg.season.hits}/${leg.season.n}`} tone={leg.season.rate >= 0.9 ? "var(--pos)" : undefined} />
          <Stat k="Worst of 10" v={leg.floor} />
          {weakest && <Stat k={weakest.label.replace(" nights", "")} v={`${weakest.hits}/${weakest.n}`} />}
        </span>
      </span>
    </button>
  );
}

export default function LadderPage({ players, slate, season, statusFor, logoFor, onOpenProp, onOpenScorecard, dataVersion }) {
  const narrow = useIsNarrow(640);
  const [target, setTarget] = useState(100);
  const [boards, setBoards] = useState(null);
  const [showAll, setShowAll] = useState(false);

  // Tonight: the first day on the slate that still has games to tip.
  const games = useMemo(() => {
    const pre = (slate || []).filter((m) => m.state !== "post" && m.state !== "in");
    const first = pre[0] ? dayKey(pre[0].date) : null;
    return pre.filter((m) => dayKey(m.date) === first).map((m) => ({
      id: m.id, eventId: eventIdOf(m), date: m.date, away: m.teamA.abbr, home: m.teamB.abbr,
    }));
  }, [slate]);
  const ids = games.map((g) => g.eventId).filter(Boolean).join(",");

  useEffect(() => {
    if (!ids) { setBoards({}); return undefined; }
    let alive = true;
    setBoards(null);
    Promise.all(ids.split(",").map((id) => fetchBookMilestones("nba", id).then((b) => [id, b])))
      .then((pairs) => { if (alive) setBoards(Object.fromEntries(pairs)); });
    return () => { alive = false; };
  }, [ids]);

  const pool = useMemo(
    () => (boards ? ladderCandidates({ players, games, milestonesByEvent: boards, season, statusFor }) : null),
    [boards, players, games, season, statusFor, dataVersion]
  );
  const ticket = useMemo(() => (pool ? assembleLadder(pool.legs, target) : null), [pool, target]);
  const open = (leg) => onOpenProp(leg.player, leg.market.id, leg.line);
  const postedGames = boards ? games.filter((g) => boards[g.eventId]).length : 0;
  const rejected = pool ? pool.rejected : [];
  const rejectedShown = showAll ? rejected : rejected.slice(0, 8);

  return (
    <div style={{ maxWidth: 820, margin: "0 auto", padding: narrow ? "16px 12px 90px" : "20px 16px 80px", display: "grid", gap: 14 }}>
      <div style={{ display: "grid", gap: 6 }}>
        <span style={eyebrow}>NBA · ladder builder{games[0] ? ` · ${dayLabel(games[0].date)}` : ""}</span>
        <h1 style={{ fontSize: narrow ? 26 : 30, lineHeight: 1.15, margin: 0 }}>Tonight&apos;s ladder</h1>
        <p style={{ fontSize: 13.5, color: "var(--text-2)", lineHeight: 1.5, margin: 0 }}>
          Each team&apos;s leading options, on DraftKings alt lines priced {PRICE_LONG} to {PRICE_SHORT}. A leg has to clear the last 5 games, 9 of the last 10, 85% of the season and the stress test. Strongest legs go in first until the ticket reaches your price.
        </p>
      </div>

      <div style={{ display: "grid", gap: 8 }}>
        <span style={eyebrow}>Target price</span>
        <div style={{ display: "flex", gap: 8, overflowX: "auto", scrollbarWidth: "none" }}>
          {TARGETS.map((t) => (
            <button key={t} type="button" style={chip(target === t)} onClick={() => setTarget(t)}>{fmtAmerican(t)}</button>
          ))}
        </div>
      </div>

      {!games.length ? (
        <div style={{ ...card, padding: 16, fontSize: 13, color: "var(--text-2)" }}>No NBA games left to tip on the schedule we can read.</div>
      ) : !pool ? (
        <div style={{ ...card, padding: 16, fontSize: 13, color: "var(--text-2)" }}>Reading DraftKings&apos; board for {games.length} games…</div>
      ) : (
        <>
          <div style={{ ...card, padding: narrow ? "14px 14px 4px" : "16px 18px 6px" }}>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 12, paddingBottom: 10 }}>
              <div style={{ display: "grid", gap: 2 }}>
                <span style={eyebrow}>The ticket · DraftKings</span>
                <span style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.05, fontVariantNumeric: "tabular-nums", color: ticket.american != null && ticket.reached ? "var(--pos)" : "var(--text)" }}>
                  {ticket.american != null ? fmtAmerican(ticket.american) : "—"}
                </span>
              </div>
              <span style={{ marginLeft: "auto", fontSize: 13, color: "var(--text-2)", textAlign: "right" }}>
                {ticket.legs.length} leg{ticket.legs.length === 1 ? "" : "s"}
                <br />
                {pool.legs.length} qualified tonight
              </span>
            </div>
            {!ticket.legs.length ? (
              <div style={{ fontSize: 13, color: "var(--text-2)", padding: "4px 0 14px", lineHeight: 1.5 }}>
                Nothing qualified tonight. {postedGames < games.length ? `DraftKings has rungs up for ${postedGames} of ${games.length} games so far; check back closer to tip.` : "Every leading option missed at least one gate. The reasons are below."}
              </div>
            ) : (
              ticket.legs.map((leg, i) => <Leg key={leg.player.id} leg={leg} n={i} logoFor={logoFor} onOpen={open} />)
            )}
          </div>

          {ticket.legs.length > 0 && (
            <div style={{ display: "grid", gap: 4, fontSize: 12.5, color: "var(--text-2)", lineHeight: 1.5 }}>
              {!ticket.reached && <span>Short of {fmtAmerican(target)} with every qualified leg in ({MAX_LEGS} at most). Fewer strong legs beats a weak one added for price.</span>}
              {ticket.sameGame && <span>Two legs share a game. DraftKings reprices same-game legs, so the ticket will come in a little shorter than shown.</span>}
              <span>Prices are DraftKings&apos; posted milestone odds. FanDuel&apos;s aren&apos;t on a free feed, so check the same rungs in the FanDuel app.</span>
            </div>
          )}

          {ticket.bench.length > 0 && (
            <div style={{ ...card, padding: narrow ? "12px 14px 2px" : "14px 18px 4px" }}>
              <span style={eyebrow}>Also qualified · swap in</span>
              {ticket.bench.map((leg, i) => <Leg key={leg.player.id} leg={leg} n={i ? 1 : 0} logoFor={logoFor} onOpen={open} />)}
            </div>
          )}

          {rejected.length > 0 && (
            <div style={{ ...card, padding: narrow ? "12px 14px" : "14px 18px", display: "grid", gap: 2 }}>
              <span style={{ ...eyebrow, marginBottom: 4 }}>Didn&apos;t make it · why</span>
              {rejectedShown.map((r) => (
                <div key={r.player.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderTop: "1px solid var(--line)" }}>
                  <PlayerAvatar name={r.player.name} alt={r.player.name} sport="nba" team={r.team} espnId={r.player.espnId} status={statusFor(r.player.espnId)} size={28} surface="var(--surface-1)" />
                  <span style={{ flex: 1, minWidth: 0, display: "grid" }}>
                    <span style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.player.name}</span>
                    <span style={{ fontSize: 12, color: "var(--text-2)" }}>{r.reason}</span>
                  </span>
                  <span style={{ fontSize: 12, color: "var(--dim)", whiteSpace: "nowrap" }}>{r.team}</span>
                </div>
              ))}
              {rejected.length > 8 && (
                <button type="button" onClick={() => setShowAll((v) => !v)} style={{ ...chip(false), justifySelf: "start", marginTop: 6 }}>
                  {showAll ? "Show fewer" : `Show all ${rejected.length}`}
                </button>
              )}
            </div>
          )}
          <span style={{ fontSize: 11.5, color: "var(--dim)", lineHeight: 1.5 }}>
            Counted from every game each player has played across the last two seasons; the season column is {season - 1}-{String(season).slice(2)} only. Nothing here is a prediction. {pct(0.85)} season and 9 of 10 are floors, not promises.
            {onOpenScorecard && <> <a href="/scorecard" onClick={(e) => { e.preventDefault(); onOpenScorecard(); }} style={{ color: "var(--amber-ink)", fontWeight: 600, textDecoration: "none" }}>See how the method has done →</a></>}
          </span>
        </>
      )}
    </div>
  );
}
