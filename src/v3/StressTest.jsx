import React from "react";

// The stress test card (lib/stressTest.js): the line's record on the nights
// that usually sink an over, each against the share it needs to pass.

const card = { border: "1px solid var(--line)", borderRadius: 12, background: "var(--surface-1)", display: "flex", flexDirection: "column", padding: "14px 16px", gap: 12 };
const pct = (r) => (r == null ? "—" : `${Math.round(r * 100)}%`);

const BADGE = {
  pass: { text: "Holds", color: "var(--pos)" },
  fail: { text: "Breaks", color: "var(--neg)" },
  untested: { text: "Too few games", color: "var(--dim)" },
  info: { text: "", color: "var(--text-2)" },
};

const listWords = (w) => (w.length < 3 ? w.join(" and ") : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`);

function headline(res, marketShort) {
  const lineTxt = `over ${res.line} ${marketShort}`;
  if (res.verdict === "fail") {
    const worst = res.failed.slice().sort((a, b) => a.rate - b.rate)[0];
    return {
      color: "var(--neg)",
      text: `Breaks on ${listWords(res.failed.map((t) => t.label.toLowerCase()))}`,
      sub: `${lineTxt} cleared ${worst.hits} of ${worst.n} ${worst.label.toLowerCase()}, against ${pct(res.all.rate)} overall.`,
    };
  }
  if (res.verdict === "untested") {
    return { color: "var(--text)", text: "Not enough bad nights to judge", sub: `Fewer than 5 games in each test for ${lineTxt}.` };
  }
  const tested = res.tests.filter((t) => t.gate != null && t.status === "pass");
  const floor = tested.slice().sort((a, b) => a.rate - b.rate)[0];
  return {
    color: "var(--pos)",
    text: res.untested.length ? `Holds on the bad nights tested` : "Holds up on the bad nights",
    sub: floor ? `${lineTxt}: weakest test is ${floor.label.toLowerCase()} at ${floor.hits} of ${floor.n}.` : lineTxt,
  };
}

export default function StressTest({ result, marketShort, isPhone = false }) {
  if (!result) return null;
  const h = headline(result, marketShort);
  return (
    <div style={card}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 14, fontWeight: 650 }}>Stress test</span>
        <span style={{ fontSize: 12, color: "var(--dim)" }}>how this line did when things went wrong · last two seasons</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
        <span style={{ fontSize: 18, fontWeight: 700, color: h.color }}>{h.text}</span>
        <span style={{ fontSize: 12.5, color: "var(--text-2)" }}>{h.sub}</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column" }}>
        {result.tests.map((t) => {
          const b = BADGE[t.status];
          return (
            <div key={t.id} style={{ display: "grid", gridTemplateColumns: isPhone ? "1fr auto" : "1fr 84px 56px 150px", alignItems: "center", gap: 10, padding: "9px 0", borderTop: "1px solid var(--line)" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{t.label}</span>
                <span style={{ fontSize: 11.5, color: "var(--dim)" }}>
                  {t.detail}{isPhone && t.gate != null ? ` · needs ${pct(t.gate)}` : ""}
                </span>
              </div>
              {isPhone ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
                  <span style={{ fontSize: 15, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: b.color === "var(--dim)" ? "var(--text)" : b.color }}>
                    {t.n ? `${t.hits} of ${t.n}` : "0 games"}
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 600, color: b.color }}>{t.n ? pct(t.rate) : ""}{b.text ? ` · ${b.text}` : ""}</span>
                </div>
              ) : (
                <>
                  <span style={{ fontSize: 14, fontWeight: 700, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                    {t.n ? `${t.hits} of ${t.n}` : "0 games"}
                  </span>
                  <span style={{ fontSize: 14, fontWeight: 700, textAlign: "right", fontVariantNumeric: "tabular-nums", color: t.status === "info" ? "var(--text)" : b.color }}>
                    {t.n ? pct(t.rate) : "—"}
                  </span>
                  <span style={{ fontSize: 11.5, fontWeight: 600, textAlign: "right", color: b.color }}>
                    {t.gate != null ? `${b.text} · needs ${pct(t.gate)}` : "for context"}
                  </span>
                </>
              )}
            </div>
          );
        })}
      </div>

      <span style={{ fontSize: 11.5, color: "var(--dim)" }}>
        Every game he played, all minutes, against {result.all.hits} of {result.all.n} ({pct(result.all.rate)}) overall. Fewer than 5 games in a test is shown, not graded.
      </span>
    </div>
  );
}
