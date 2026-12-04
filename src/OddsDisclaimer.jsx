import React from "react";

// Where every number that looks like a price comes from. Shown at the foot of
// every page (Alex, 2026-12-04: "i dont want lines on here misleading users").
// Kept true to the site: book prices are DraftKings', and the odds labelled
// IMPLIED are the player's own hit rate written as odds, which is not a price.
export default function OddsDisclaimer({ compact = false }) {
  return (
    <footer
      role="note"
      style={{
        maxWidth: 1600, margin: "0 auto", boxSizing: "border-box",
        padding: compact ? "18px 16px 24px" : "28px 24px 32px",
        borderTop: "1px solid var(--line)",
        fontSize: compact ? 11.5 : 12, lineHeight: 1.55, color: "var(--dim)",
      }}
    >
      <b style={{ color: "var(--text-2)", fontWeight: 600 }}>About the odds.</b>{" "}
      Every sportsbook price and alt line on this site is pulled from DraftKings, as DraftKings posted it, and may have moved since.
      Odds marked IMPLIED, and lines with no DraftKings price beside them, are worked out from the player&apos;s own past games. They
      are not a sportsbook&apos;s price or line. Always check the price in your sportsbook before you bet. This site takes no wagers.
    </footer>
  );
}
