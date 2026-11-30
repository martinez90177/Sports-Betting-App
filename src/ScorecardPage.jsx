import React, { useMemo, useState } from "react";
import useIsNarrow from "./lib/useIsNarrow.js";
import { buildScorecard } from "./lib/scorecard.js";

// The public scorecard (lib/scorecard.js): the site's own method, replayed over
// finished NBA games and graded, wins and losses alike.

const card = { background: "var(--surface-1)", border: "1px solid var(--line)", borderRadius: 12, padding: 16, minWidth: 0, display: "grid", gap: 12 };
const eyebrow = { fontSize: 11, fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--dim)" };
const chip = (on) => ({
  padding: "7px 13px", borderRadius: 999, cursor: "pointer", fontSize: 12.5, fontFamily: "inherit", whiteSpace: "nowrap",
  border: "1px solid var(--line)", background: on ? "var(--surface-2)" : "transparent",
  color: on ? "var(--text)" : "var(--text-2)", fontWeight: on ? 700 : 500,
});
const rate = (t) => (t.n ? t.hits / t.n : null);
const pct = (r) => (r == null ? "—" : `${Math.round(r * 100)}%`);
const tone = (r) => (r == null ? "var(--dim)" : r >= 0.7 ? "var(--pos)" : r >= 0.55 ? "var(--text)" : "var(--neg)");
const dayShort = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

// One labelled bar: how often it cleared, with the claim marked when there is one.
function Bar({ label, sub, t, claim }) {
  const r = rate(t);
  return (
    <div style={{ display: "grid", gap: 5 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontSize: 13.5, fontWeight: 600 }}>{label}</span>
        {sub && <span style={{ fontSize: 12, color: "var(--dim)" }}>{sub}</span>}
        <span style={{ marginLeft: "auto", fontSize: 15, fontWeight: 700, color: tone(r), fontVariantNumeric: "tabular-nums" }}>{pct(r)}</span>
      </div>
      <div style={{ position: "relative", height: 10, borderRadius: 99, background: "var(--bg)", border: "1px solid var(--line)" }}>
        <div style={{ position: "absolute", inset: "0 auto 0 0", width: `${Math.round((r || 0) * 100)}%`, borderRadius: 99, background: tone(r) }} />
        {claim != null && (
          <div title={`The log said ${pct(claim)}`} style={{ position: "absolute", top: -3, bottom: -3, left: `calc(${claim * 100}% - 1px)`, width: 2, background: "var(--text)", borderRadius: 2 }} />
        )}
      </div>
      <span style={{ fontSize: 11.5, color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}>
        {t.hits.toLocaleString()} of {t.n.toLocaleString()} cleared{claim != null ? ` · the log said ${pct(claim)}` : ""}
      </span>
    </div>
  );
}

export default function ScorecardPage({ players, dataVersion }) {
  const narrow = useIsNarrow(640);
  const [days, setDays] = useState(30);
  const sc = useMemo(() => buildScorecard(players, { days }), [players, days, dataVersion]);
  const r = rate(sc.overall);
  const passR = rate(sc.ladder.pass);
  const failR = rate(sc.ladder.fail);
  const maxDay = Math.max(1, ...sc.byDay.map((d) => d.n));

  return (
    <div style={{ maxWidth: 820, margin: "0 auto", padding: narrow ? "16px 12px 90px" : "20px 16px 80px", display: "grid", gap: 14 }}>
      <div style={{ display: "grid", gap: 6 }}>
        <span style={eyebrow}>NBA · scorecard</span>
        <h1 style={{ fontSize: narrow ? 26 : 30, lineHeight: 1.15, margin: 0 }}>How our props actually did</h1>
        <p style={{ fontSize: 13.5, color: "var(--text-2)", lineHeight: 1.5, margin: 0 }}>
          Every prop that had cleared 8 or more of its last 10 going into a game, at the line the feed would have set that night, graded against the box score that followed. Wins and losses both, nothing hidden.
        </p>
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        {[7, 14, 30].map((d) => <button key={d} type="button" style={chip(days === d)} onClick={() => setDays(d)}>Last {d} days</button>)}
      </div>

      {!sc.overall.n ? (
        <div style={{ ...card, fontSize: 13, color: "var(--text-2)" }}>Game logs are still loading. The scorecard appears as soon as they do.</div>
      ) : (
        <>
          <div style={{ ...card, gridTemplateColumns: narrow ? "1fr" : "auto 1fr", alignItems: "center", gap: narrow ? 12 : 24 }}>
            <div style={{ display: "grid", gap: 2 }}>
              <span style={eyebrow}>8-of-10 props · last {days} days</span>
              <span style={{ fontSize: 44, fontWeight: 800, lineHeight: 1, color: tone(r), fontVariantNumeric: "tabular-nums" }}>{pct(r)}</span>
              <span style={{ fontSize: 13, color: "var(--text-2)" }}>{sc.overall.hits.toLocaleString()} of {sc.overall.n.toLocaleString()} cleared</span>
            </div>
            {sc.byDay.length > 1 && (
              <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 64 }}>
                  {sc.byDay.map((d) => (
                    <div key={d.date} title={`${dayShort(d.date)}: ${d.hits} of ${d.n} (${pct(rate(d))})`}
                      style={{ flex: 1, minWidth: 3, height: `${Math.max(8, (d.n / maxDay) * 100)}%`, borderRadius: 3, background: tone(rate(d)), opacity: 0.9 }} />
                  ))}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--dim)" }}>
                  <span>{dayShort(sc.byDay[0].date)}</span>
                  <span>{dayShort(sc.byDay[sc.byDay.length - 1].date)}</span>
                </div>
                <span style={{ fontSize: 11, color: "var(--dim)" }}>One bar a night: taller is more props, green is 70%+ cleared, red under 55%.</span>
              </div>
            )}
          </div>

          {sc.ladder.all.n > 0 && (
          <div style={card}>
            <span style={eyebrow}>Ladder legs and the stress test</span>
            <p style={{ fontSize: 13, color: "var(--text-2)", lineHeight: 1.5, margin: 0 }}>
              Ladder-style rungs replayed: points and combo lines his second-worst of the last 10 had cleared, kept only when the last 5 and 85% of the season had cleared too. Then split by what the stress test said before the game.
              {passR != null && failR != null ? ` Rungs that passed cleared ${pct(passR)}; rungs that failed cleared ${pct(failR)}.` : ""}
            </p>
            <Bar label="Every ladder rung" t={sc.ladder.all} />
            <Bar label="Passed the stress test" t={sc.ladder.pass} />
            <Bar label="Failed it" t={sc.ladder.fail} />
            {sc.ladder.untested.n > 0 && <Bar label="Too few bad nights to test" t={sc.ladder.untested} />}
          </div>
          )}

          <div style={card}>
            <span style={eyebrow}>Is the hit rate honest?</span>
            <p style={{ fontSize: 13, color: "var(--text-2)", lineHeight: 1.5, margin: 0 }}>
              What each last-10 record went on to do. The white mark is what the record claimed; a bar short of it means that record oversold.
            </p>
            {sc.bands.map((b) => <Bar key={b.cleared} label={`${b.cleared} of last 10`} t={b} claim={b.claim} />)}
          </div>

          <div style={card}>
            <span style={eyebrow}>By market</span>
            {sc.markets.map((m) => <Bar key={m.label} label={m.label} t={m} />)}
          </div>

          <span style={{ fontSize: 11.5, color: "var(--dim)", lineHeight: 1.5 }}>
            Players on today&apos;s rosters, every game they played in the window. The line is the player&apos;s median from the games before, minus a half point, the way the feed sets it. No 0.5 lines and nothing under half his average. Book prices aren&apos;t replayed: no free feed keeps old ones.
          </span>
        </>
      )}
    </div>
  );
}
