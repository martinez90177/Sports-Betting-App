import React, { useEffect, useMemo, useState } from "react";
import PlayerAvatar from "./PlayerAvatar.jsx";
import useIsNarrow from "./lib/useIsNarrow.js";
import { fetchBookMilestones } from "./lib/espnProps.js";
import { fetchNbaSlate } from "./lib/gamesData.js";
import { ladderCandidates, assembleLadder, fmtAmerican, MAX_LEGS, NBA_LADDER, NFL_LADDER } from "./lib/ladderBuilder.js";

// Tonight's ladder: the safest alt-line overs on the NBA or NFL slate, at
// real DraftKings prices, built into one ticket (lib/ladderBuilder.js).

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

function Leg({ leg, n, logoFor, onOpen, sport, cfg }) {
  const s = leg.stress;
  const weakest = s ? s.tests.filter((t) => t.gate != null && t.status !== "untested").sort((a, b) => a.rate - b.rate)[0] : null;
  return (
    <button type="button" onClick={() => onOpen(leg)}
      style={{ display: "flex", gap: 12, alignItems: "flex-start", width: "100%", textAlign: "left", background: "none", border: 0, borderTop: n ? "1px solid var(--line)" : 0, padding: "12px 0", color: "inherit", font: "inherit", cursor: "pointer" }}>
      <PlayerAvatar name={leg.player.name} alt={leg.player.name} sport={sport} team={leg.team} espnId={leg.player.espnId} status={leg.status} size={42} surface="var(--surface-1)" />
      <span style={{ flex: 1, minWidth: 0, display: "grid", gap: 5 }}>
        <span style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <span style={{ fontSize: 15.5, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{leg.player.name}</span>
          <span style={{ marginLeft: "auto", flex: "none", fontSize: 15, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: leg.american == null ? "var(--dim)" : undefined }}>{leg.american != null ? fmtAmerican(leg.american) : ""}</span>
        </span>
        <b style={{ fontSize: 13.5, color: "var(--amber-ink)" }}>{leg.at}+ {leg.market.label}</b>
        <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--text-2)" }}>
          <img src={logoFor(leg.opp)} alt="" width={16} height={16} />
          <span style={{ whiteSpace: "nowrap" }}>{leg.team === leg.game.home ? "vs" : "@"} {leg.opp} · {timeLabel(leg.game.date)}</span>
        </span>
        {leg.role ? <RoleStats leg={leg} weakest={weakest} /> : (
        <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Stat k={`Last ${cfg.mid.n}`} v={`${leg.l10.hits}/${leg.l10.n}`} tone="var(--pos)" />
          <Stat k="Season" v={`${leg.season.hits}/${leg.season.n}`} tone={leg.season.rate >= 0.9 ? "var(--pos)" : undefined} />
          <Stat k={`Worst of ${cfg.mid.n}`} v={leg.floor} />
          {weakest && <Stat k={weakest.label.replace(/ (nights|games)$/, "")} v={`${weakest.hits}/${weakest.n}`} />}
        </span>
        )}
      </span>
    </button>
  );
}

// NBA legs: the record in his usual role with tonight's teammates, then
// venue, then this opponent's band, then what the role floors set aside.
function RoleStats({ leg, weakest }) {
  const { role, venue, band, removed } = leg.role;
  const ctx = leg.ctx || {};
  const f = ctx.floors;
  const home = leg.team === leg.game.home;
  const green = (r) => (r != null && r >= 0.9 ? "var(--pos)" : undefined);
  const who = [
    ...(ctx.without || []).map((n) => `without ${n}`),
    ...(ctx.withs || []).map((n) => `with ${n}`),
    ...(ctx.departed || []).map((n) => `since ${n} left`),
  ];
  return (
    <span style={{ display: "grid", gap: 6 }}>
      <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <Stat k="Usual role" v={`${role.hits}/${role.n}`} tone={green(role.rate)} />
        {venue.n > 0 && <Stat k={home ? "Home" : "Away"} v={`${venue.hits}/${venue.n}`} tone={green(venue.rate)} />}
        {band && band.n > 0 && <Stat k={`vs D #${band.lo}-${band.hi}`} v={`${band.hits}/${band.n}`} tone={green(band.rate)} />}
        {role.low != null && <Stat k="Lowest" v={role.low} />}
        <Stat k={`Last ${leg.l10.n}`} v={`${leg.l10.hits}/${leg.l10.n}`} />
      </span>
      {leg.warning && (
        <span style={{ fontSize: 12, lineHeight: 1.45, color: "var(--amber-ink)" }}>
          Watch: {leg.warning}. The rest of his record holds; this is how the leg loses.
        </span>
      )}
      <span style={{ fontSize: 12, lineHeight: 1.45, color: "var(--text-2)" }}>
        {band ? <>{leg.opp} ranks #{band.rank} of {band.of} against his position here (#{band.of} softest). </> : null}
        {f ? <>Usual role: {f.minutes}+ minutes, {f.fga}+ shots, {f.plays}+ plays used{who.length ? <>, {who.join(", ")}</> : null}. </> : null}
        {removed.n > 0 ? <>When the role didn&apos;t show up ({removed.n} games) he cleared {removed.hits}.</> : null}
      </span>
    </span>
  );
}

const SPORTS = [{ id: "nba", label: "NBA" }, { id: "nfl", label: "NFL" }];
const readSport = () => { try { return localStorage.getItem("ladderSport") === "nfl" ? "nfl" : "nba"; } catch { return "nba"; } };

// nba / nfl: { players, season, statusFor, logoFor, onOpenProp, dataVersion }
// plus NBA's `slate` (the schedule's matchups) or NFL's `games` (this week's
// games still to play, with ESPN event ids) and `isStarter`.
export default function LadderPage({ nba, nfl, onOpenScorecard }) {
  const narrow = useIsNarrow(640);
  const [sport, setSportState] = useState(readSport);
  const setSport = (v) => { setSportState(v); try { localStorage.setItem("ladderSport", v); } catch { /* private mode */ } };
  const src = sport === "nfl" ? nfl : nba;
  const cfg = sport === "nfl" ? NFL_LADDER : NBA_LADDER;
  const { players, season, statusFor, isStarter, logoFor, onOpenProp, dataVersion, defRankOf } = src;
  const [target, setTarget] = useState(100);
  const [boards, setBoards] = useState(null);
  const [showAll, setShowAll] = useState(false);

  // The first day on the slate that still has games to play.
  const slateKey = sport === "nfl"
    ? (src.games || []).map((g) => `${g.eventId}@${g.date}`).join(",")
    : (src.slate || []).map((m) => `${m.id}:${m.state}`).join(",");
  const games = useMemo(() => {
    const pre = sport === "nfl"
      ? (src.games || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)))
      : (src.slate || []).filter((m) => m.state !== "post" && m.state !== "in").map((m) => ({
        id: m.id, eventId: eventIdOf(m), date: m.date, away: m.teamA.abbr, home: m.teamB.abbr,
      }));
    const first = pre[0] ? dayKey(pre[0].date) : null;
    return pre.filter((m) => dayKey(m.date) === first);
  }, [sport, slateKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const ids = games.map((g) => g.eventId).filter(Boolean).join(",");

  useEffect(() => {
    setShowAll(false);
    if (!ids) { setBoards({}); return undefined; }
    let alive = true;
    setBoards(null);
    Promise.all(ids.split(",").map((id) => fetchBookMilestones(sport, id).then((b) => [id, b])))
      .then((pairs) => { if (alive) setBoards(Object.fromEntries(pairs)); });
    return () => { alive = false; };
  }, [ids, sport]);

  // Tonight's DraftKings spreads (NBA), so the blowout check reads this game.
  const [spreads, setSpreads] = useState({});
  const firstDay = games[0] ? dayKey(games[0].date) : null;
  useEffect(() => {
    if (sport !== "nba" || !firstDay) { setSpreads({}); return undefined; }
    let alive = true;
    fetchNbaSlate(firstDay).then((res) => {
      if (!alive || !res || !res.games) return;
      const out = {};
      res.games.forEach((g) => {
        const sp = g.lines && g.lines.spread;
        if (!sp || sp.home == null) return;
        out[String(g.espnEventId)] = { [g.home.abbr]: sp.home, [g.away.abbr]: sp.away ?? -sp.home };
      });
      setSpreads(out);
    });
    return () => { alive = false; };
  }, [sport, firstDay]);
  const spreadFor = (eventId, team) => {
    const s = spreads[String(eventId)];
    return s && Number.isFinite(s[team]) ? s[team] : null;
  };

  // Keyed on the data version rather than the players array, which the parent
  // rebuilds on every render.
  const pool = useMemo(
    () => (boards ? ladderCandidates({ players: players(), games, milestonesByEvent: boards, season, statusFor, isStarter, defRankOf, spreadFor, cfg }) : null),
    [boards, games, season, dataVersion, sport, spreads] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const ticket = useMemo(
    () => (pool ? assembleLadder(pool.legs, target, { maxPerGame: games.length === 1 ? MAX_LEGS : 2, priced: cfg.priced, legCount: cfg.legs || MAX_LEGS }) : null),
    [pool, target, games.length]
  );
  const open = (leg) => onOpenProp(leg.player, leg.market.id, leg.line);
  const postedGames = boards ? games.filter((g) => boards[g.eventId]).length : 0;
  const rejected = pool ? pool.rejected : [];
  const rejectedShown = showAll ? rejected : rejected.slice(0, 8);
  const isNfl = sport === "nfl";
  const weekday = games[0] ? new Date(games[0].date).toLocaleDateString("en-US", { ...ET, weekday: "long" }) : null;
  const teamsOnTicket = ticket ? new Set(ticket.legs.map((l) => l.team)).size : 0;

  return (
    <div style={{ maxWidth: 820, margin: "0 auto", padding: narrow ? "16px 12px 90px" : "20px 16px 80px", display: "grid", gap: 14 }}>
      <div style={{ display: "flex", gap: 6, padding: 3, borderRadius: 999, border: "1px solid var(--line)", background: "var(--surface-1)", justifySelf: narrow ? "stretch" : "start" }}>
        {SPORTS.map((x) => (
          <button key={x.id} type="button" onClick={() => setSport(x.id)}
            style={{ ...chip(sport === x.id), flex: narrow ? 1 : "none", border: 0, minWidth: 72, textAlign: "center" }}>{x.label}</button>
        ))}
      </div>
      <div style={{ display: "grid", gap: 6 }}>
        <span style={eyebrow}>{isNfl ? "NFL" : "NBA"} · ladder builder{games[0] ? ` · ${dayLabel(games[0].date)}` : ""}</span>
        <h1 style={{ fontSize: narrow ? 26 : 30, lineHeight: 1.15, margin: 0 }}>
          {isNfl && weekday ? `${weekday}'s ladder` : "Tonight's ladder"}
        </h1>
        <p style={{ fontSize: 13.5, color: "var(--text-2)", lineHeight: 1.5, margin: 0 }}>
          {isNfl
            ? <>Each team&apos;s starting quarterback, lead back and top two targets, on the alt rungs DraftKings has posted. A leg has to clear 4 of the last 5 games, 7 of the last 8 and 80% of the season, with his middle game well over the rung, and pass the stress test: low-volume games, losing big, winning big and a stalled offence.</>
            : <>Each team&apos;s leading options tonight, on DraftKings alt lines priced {cfg.priceLong} to {cfg.priceShort}. Each player is read in his usual role: games with tonight&apos;s teammates in or out, and at least this season&apos;s lowest minutes, shots and plays. A leg needs 85% of those games, 80% at tonight&apos;s venue, 75% against defenses ranked near tonight&apos;s and 7 of his last 10. The stress test shows how each leg loses, and cuts it only when a test is under 60%.</>}
          {" "}{cfg.priced ? "Strongest legs go in first until the ticket reaches your price." : "Strongest legs go in first."}
        </p>
      </div>

      {cfg.priced && <div style={{ display: "grid", gap: 8 }}>
        <span style={eyebrow}>Target price</span>
        <div style={{ display: "flex", gap: 8, overflowX: "auto", scrollbarWidth: "none" }}>
          {TARGETS.map((t) => (
            <button key={t} type="button" style={chip(target === t)} onClick={() => setTarget(t)}>{fmtAmerican(t)}</button>
          ))}
        </div>
      </div>}

      {!games.length ? (
        <div style={{ ...card, padding: 16, fontSize: 13, color: "var(--text-2)" }}>{isNfl ? "No NFL games left this week on the schedule we can read." : "No NBA games left to tip on the schedule we can read."}</div>
      ) : !pool ? (
        <div style={{ ...card, padding: 16, fontSize: 13, color: "var(--text-2)" }}>Reading DraftKings&apos; board for {games.length} games…</div>
      ) : (
        <>
          <div style={{ ...card, padding: narrow ? "14px 14px 4px" : "16px 18px 6px" }}>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 12, paddingBottom: 10 }}>
              <div style={{ display: "grid", gap: 2 }}>
                <span style={eyebrow}>The ticket · DraftKings</span>
                {!cfg.priced ? (
                  <span style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.3, paddingTop: 4 }}>Price it in the DraftKings app</span>
                ) : <span style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.05, fontVariantNumeric: "tabular-nums", color: ticket.american != null && ticket.reached ? "var(--pos)" : "var(--text)" }}>
                  {ticket.american != null ? fmtAmerican(ticket.american) : "—"}
                </span>}
              </div>
              <span style={{ marginLeft: "auto", fontSize: 13, color: "var(--text-2)", textAlign: "right" }}>
                {ticket.legs.length} leg{ticket.legs.length === 1 ? "" : "s"}
                <br />
                {pool.legs.length} qualified{isNfl ? "" : " tonight"}
              </span>
            </div>
            {!ticket.legs.length ? (
              <div style={{ fontSize: 13, color: "var(--text-2)", padding: "4px 0 14px", lineHeight: 1.5 }}>
                Nothing qualified {isNfl ? "for this slate" : "tonight"}. {postedGames < games.length ? `DraftKings has rungs up for ${postedGames} of ${games.length} games so far; check back closer to ${isNfl ? "kickoff" : "tip"}.` : "Every leading option missed at least one gate. The reasons are below."}
              </div>
            ) : (
              ticket.legs.map((leg, i) => <Leg key={leg.player.id} leg={leg} n={i} logoFor={logoFor} onOpen={open} sport={sport} cfg={cfg} />)
            )}
          </div>

          {ticket.legs.length > 0 && (
            <div style={{ display: "grid", gap: 4, fontSize: 12.5, color: "var(--text-2)", lineHeight: 1.5 }}>
              {cfg.priced && !ticket.reached && <span>Short of {fmtAmerican(target)} with every qualified leg in ({MAX_LEGS} at most). Fewer strong legs beats a weak one added for price.</span>}
              {isNfl && games.length === 1 && teamsOnTicket === 1 && <span>Every leg is from one team. In a one-game slate, look for a rung on the other side that holds up against this defense too.</span>}
              {ticket.sameGame && <span>{cfg.priced ? "Two legs share a game. DraftKings reprices same-game legs, so the ticket will come in a little shorter than shown." : "Legs share a game, so DraftKings prices them as a same-game parlay, a little shorter than the legs alone."}</span>}
              {cfg.priced
                ? <span>Prices are DraftKings&apos; posted milestone odds. FanDuel&apos;s aren&apos;t on a free feed, so check the same rungs in the FanDuel app.</span>
                : <span>These are rungs DraftKings has posted, each at the highest one that clears every check. The free feed lists NFL rungs without prices, so build the ticket in the DraftKings app and check the same rungs on FanDuel. Legs here are the strongest {cfg.legs}, {games.length === 1 ? "three from either team at most" : "two a game at most"}.</span>}
            </div>
          )}

          {ticket.bench.length > 0 && (
            <div style={{ ...card, padding: narrow ? "12px 14px 2px" : "14px 18px 4px" }}>
              <span style={eyebrow}>Also qualified · swap in</span>
              {ticket.bench.map((leg, i) => <Leg key={leg.player.id} leg={leg} n={i ? 1 : 0} logoFor={logoFor} onOpen={open} sport={sport} cfg={cfg} />)}
            </div>
          )}

          {rejected.length > 0 && (
            <div style={{ ...card, padding: narrow ? "12px 14px" : "14px 18px", display: "grid", gap: 2 }}>
              <span style={{ ...eyebrow, marginBottom: 4 }}>Didn&apos;t make it · why</span>
              {rejectedShown.map((r) => (
                <div key={r.player.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderTop: "1px solid var(--line)" }}>
                  <PlayerAvatar name={r.player.name} alt={r.player.name} sport={sport} team={r.team} espnId={r.player.espnId} status={statusFor(r.player.espnId)} size={28} surface="var(--surface-1)" />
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
            {isNfl
              ? <>Counted from every game each player has played across the last two seasons; the season column is {season} only. Nothing here is a prediction. {pct(cfg.seasonRate)} season and {cfg.mid.need} of {cfg.mid.n} are floors, not promises.</>
              : <>Counted from his games with his current team over the last two seasons. Usual-role floors come from his lowest this season, a touch lower to be safe, ignoring one freak low. &quot;Plays used&quot; is shots, free-throw trips and turnovers, standing in for usage. Nothing here is a prediction.</>}
            {" "}Prices are DraftKings&apos; own, as posted.
            {onOpenScorecard && <> <a href="/scorecard" onClick={(e) => { e.preventDefault(); onOpenScorecard(); }} style={{ color: "var(--amber-ink)", fontWeight: 600, textDecoration: "none" }}>See how the method has done →</a></>}
          </span>
        </>
      )}
    </div>
  );
}
