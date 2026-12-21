import { useEffect, useState, type CSSProperties } from "react";
import type { GrokTheme } from "./theme";
import { Button, CodeBlock, ConnectionsList, Input, Metrics, Section, Table, Text, type TableCell } from "./ui";
import { subOutChoice, type ClubProfile } from "./clubProfile";
import {
  MAX_ON_COURT,
  PERIODS,
  PERIOD_LABELS,
  PRIMARY_STATS,
  SECONDARY_STATS,
  applyOpponent,
  applyStat,
  assistConnections,
  clearedSheet,
  colorForPlayer,
  fgAttempts,
  fgMade,
  formatMadeAttempts,
  formatPct,
  fromJson,
  gameSnapshot,
  homePoints,
  lineFor,
  loadGames,
  loadState,
  opponentTotal,
  basketballJerseyNumber,
  playerTag,
  points,
  resetView,
  saveGames,
  saveState,
  sheetHasActivity,
  teamLine,
  toCsv,
  toJson,
  undoState,
  type BbPlayer,
  type BbStat,
  type BbState,
  type PeriodView,
} from "./basketball";
import { compactPlayerLabel, formatConnectionLine } from "./connections";
import { PlayerIdentity, rosterColorIndex } from "./jersey";
import { pdfFilename, saveStatPdf, type PdfTable } from "./savePdf";

type Layout = "cards" | "board" | "phone";

function useLayout(): Layout {
  const pick = (): Layout => {
    if (typeof window === "undefined") return "cards";
    if (window.matchMedia("(orientation: landscape) and (max-width: 1100px)").matches) return "phone";
    if (window.matchMedia("(min-width: 1101px)").matches) return "board";
    return "cards";
  };
  const [layout, setLayout] = useState<Layout>(pick);
  useEffect(() => {
    const queries = [
      window.matchMedia("(orientation: landscape) and (max-width: 1100px)"),
      window.matchMedia("(min-width: 1101px)"),
    ];
    const sync = () => setLayout(pick());
    queries.forEach((query) => query.addEventListener("change", sync));
    sync();
    return () => queries.forEach((query) => query.removeEventListener("change", sync));
  }, []);
  return layout;
}

function toneFor(stat: BbStat): "make" | "miss" | "play" | "block" {
  if (stat === "fg2m" || stat === "fg3m" || stat === "ftm") return "make";
  if (stat === "fg2x" || stat === "fg3x" || stat === "ftx" || stat === "to") return "miss";
  if (stat === "blk") return "block";
  return "play";
}

export function BasketballSheet({ club, theme }: { club: ClubProfile; theme: GrokTheme }) {
  const layout = useLayout();
  const [state, setState] = useState<BbState>(() => loadState());
  const [games, setGames] = useState(() => loadGames());
  const [subOutId, setSubOutId] = useState<string | null>(null);
  const [pendingIn, setPendingIn] = useState<string | null>(null);
  const [draft, setDraft] = useState({ number: "", name: "", position: "" });
  const [copied, setCopied] = useState<"csv" | "json" | null>(null);
  const [pdfNote, setPdfNote] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    saveGames(games);
  }, [games]);

  const clubName = club.clubName.trim() || "Home Club";
  const readOnly = state.period === "game";
  const onCourt = state.players.filter((player) => player.onCourt);
  const bench = state.players.filter((player) => !player.onCourt);
  const courtFull = onCourt.length >= MAX_ON_COURT;
  const home = homePoints(state.stats, state.players);
  const oppScore = opponentTotal(state.opponentByPeriod);
  const viewLine = teamLine(state.stats, state.players, state.period);
  const gameLine = teamLine(state.stats, state.players, "game");
  const subOutPlayer = state.players.find((player) => player.id === subOutId) ?? null;
  const last = state.history[state.history.length - 1];
  const viewConnections = assistConnections(state.history, state.period);
  const connectionLabel = (playerId: string): string => {
    const player = state.players.find((item) => item.id === playerId);
    if (player) return compactPlayerLabel(player.number, player.name, playerTag(player));
    const labeled = state.history.find((event) => event.kind === "stat" && event.playerId === playerId);
    return labeled && labeled.kind === "stat" ? labeled.playerLabel : playerId;
  };
  const connectionItems = viewConnections.map((item) => ({
    key: `${item.fromId}-${item.toId}`,
    label: formatConnectionLine(connectionLabel(item.fromId), connectionLabel(item.toId), item.count),
    detail: item.twoMade || item.threeMade ? `${item.twoMade} 2PT · ${item.threeMade} 3PT` : undefined,
  }));

  const tapStyle = (stat: BbStat): CSSProperties => {
    const tone = toneFor(stat);
    const background =
      tone === "make"
        ? theme.fill.successSubtle
        : tone === "miss"
          ? theme.fill.dangerSubtle
          : tone === "block"
            ? theme.fill.warningSubtle
            : theme.fill.accentSubtle;
    return {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
      padding: "8px 4px",
      minHeight: 52,
      borderRadius: theme.radius.md,
      border: `1px solid ${tone === "make" ? theme.border.strong : theme.border.default}`,
      background,
      color: theme.text.primary,
      cursor: readOnly ? "not-allowed" : "pointer",
      opacity: readOnly ? 0.55 : 1,
      fontFamily: theme.font.family,
    };
  };

  const groupGrid = (cols: number, divider: boolean): CSSProperties => ({
    display: "grid",
    gridTemplateColumns: `repeat(${cols}, minmax(56px, 1fr))`,
    gap: 6,
    borderLeft: divider ? `1px solid ${theme.border.subtle}` : "none",
    paddingLeft: divider ? 8 : 0,
  });

  const boardRowStyle: CSSProperties = {
    display: "grid",
    gridTemplateColumns:
      "minmax(150px, 1.35fr) minmax(250px, 4fr) minmax(130px, 2fr) minmax(130px, 2fr) minmax(190px, 3fr) minmax(74px, 0.75fr)",
    gap: 8,
    alignItems: "center",
    padding: "10px 6px",
    borderBottom: `1px solid ${theme.border.subtle}`,
  };

  const record = (player: BbPlayer, stat: BbStat) => {
    if (readOnly) return;
    setState((prev) => applyStat(prev, player, stat));
  };

  const addPlayer = (toCourt: boolean) => {
    const name = draft.name.trim();
    const number = draft.number.trim();
    const position = draft.position.trim();
    if (!name && !number) return;
    setState((prev) => {
      const place = toCourt && prev.players.filter((player) => player.onCourt).length < MAX_ON_COURT;
      return {
        ...prev,
        players: [
          ...prev.players,
          {
            id: `b${Date.now().toString(36)}${prev.players.length}`,
            number,
            name,
            position,
            onCourt: place,
          },
        ],
      };
    });
    setDraft({ number: "", name: "", position: "" });
  };

  const swap = (outId: string, inId: string) => {
    setState((prev) => {
      const next = prev.players.map((player) => ({ ...player }));
      const outIdx = next.findIndex((player) => player.id === outId);
      const inIdx = next.findIndex((player) => player.id === inId);
      if (outIdx < 0 || inIdx < 0) return prev;
      const outgoing = { ...next[outIdx], onCourt: false };
      const incoming = { ...next[inIdx], onCourt: true };
      next[outIdx] = incoming;
      next[inIdx] = outgoing;
      return { ...prev, players: next };
    });
    setSubOutId(null);
    setPendingIn(null);
  };

  const move = (id: string, toCourt: boolean) => {
    if (toCourt && courtFull) return;
    setState((prev) => ({
      ...prev,
      players: prev.players.map((player) => (player.id === id ? { ...player, onCourt: toCourt } : player)),
    }));
    if (subOutId === id) setSubOutId(null);
    if (pendingIn === id) setPendingIn(null);
  };

  const onCourtSub = (id: string) => {
    if (pendingIn) {
      swap(id, pendingIn);
      return;
    }
    if (subOutChoice(bench.length) === "modal") {
      setSubOutId(id);
      return;
    }
    move(id, false);
  };

  const onBenchSub = (id: string) => {
    if (!courtFull) {
      move(id, true);
      return;
    }
    setSubOutId(null);
    setPendingIn((prev) => (prev === id ? null : id));
  };

  const saveGame = (andClear: boolean) => {
    if (!sheetHasActivity(state) && andClear) {
      setState((prev) => clearedSheet(prev));
      return;
    }
    if (sheetHasActivity(state)) {
      setGames((prev) => [...prev, gameSnapshot(state, clubName)].slice(-20));
    }
    if (andClear) setState((prev) => clearedSheet(prev));
    setPdfNote(andClear ? "Game saved. Sheet cleared. Roster kept." : "Game saved to history on this device.");
  };

  const savePdf = () => {
    const columns = ["#", "Player", "PTS", "REB", "AST", "2PT", "3PT", "FT", "FG%", "STL", "BLK", "TO"];
    const rowFor = (player: BbPlayer): string[] => {
      const line = lineFor(state.stats, player.id, "game");
      const spot = player.position.trim() ? ` · ${player.position.trim()}` : "";
      const benchNote = player.onCourt ? "" : " (Bench)";
      const shown = player.name.trim() || playerTag(player);
      return [
        player.number ? `#${player.number}` : "—",
        `${shown}${spot}${benchNote}`,
        String(points(line)),
        String(line.reb),
        String(line.ast),
        formatMadeAttempts(line.fg2m, line.fg2x),
        formatMadeAttempts(line.fg3m, line.fg3x),
        formatMadeAttempts(line.ftm, line.ftx),
        formatPct(fgMade(line), fgAttempts(line)),
        String(line.stl),
        String(line.blk),
        String(line.to),
      ];
    };
    const totals = gameLine;
    const rows = state.players.map(rowFor);
    rows.push([
      "",
      "Team Total",
      String(points(totals)),
      String(totals.reb),
      String(totals.ast),
      formatMadeAttempts(totals.fg2m, totals.fg2x),
      formatMadeAttempts(totals.fg3m, totals.fg3x),
      formatMadeAttempts(totals.ftm, totals.ftx),
      formatPct(fgMade(totals), fgAttempts(totals)),
      String(totals.stl),
      String(totals.blk),
      String(totals.to),
    ]);
    const opponent = state.opponent.trim() || "Opponent";
    const filename = pdfFilename("basketball", opponent);
    const gameConnections = assistConnections(state.history, "game");
    const tables: PdfTable[] = [{ title: "Game box score", columns, rows }];
    if (gameConnections.length > 0) {
      tables.push({
        title: "Assist Connections",
        columns: ["Passer -> Scorer", "2PT", "3PT", "Total"],
        rows: gameConnections.map((item) => [
          `${connectionLabel(item.fromId)} -> ${connectionLabel(item.toId)}`,
          String(item.twoMade),
          String(item.threeMade),
          String(item.count),
        ]),
        emphasizeLastRow: false,
      });
    }
    void saveStatPdf({
      filename,
      sportLabel: "Basketball",
      clubName,
      opponent,
      score: `${home} - ${oppScore}`,
      primaryColor: club.primaryColor,
      secondaryColor: club.secondaryColor,
      tables,
      notes: [
        `FG% ${formatPct(fgMade(totals), fgAttempts(totals))}    3P% ${formatPct(totals.fg3m, totals.fg3m + totals.fg3x)}    FT% ${formatPct(totals.ftm, totals.ftm + totals.ftx)}`,
      ],
    })
      .then((how) => setPdfNote(how === "shared" ? "Share sheet opened." : `PDF saved to your device. ${filename}`))
      .catch(() => setPdfNote("Couldn't save the PDF."));
  };

  const downloadText = (filename: string, text: string, type: string) => {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const copyText = (kind: "csv" | "json", text: string) => {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(kind);
      setTimeout(() => setCopied(null), 1600);
    });
  };

  const updatePlayer = (id: string, field: "number" | "name" | "position", value: string) => {
    setState((prev) => ({
      ...prev,
      players: prev.players.map((player) => (player.id === id ? { ...player, [field]: value } : player)),
    }));
  };

  const removePlayer = (id: string) => {
    setState((prev) => ({ ...prev, players: prev.players.filter((player) => player.id !== id) }));
    if (subOutId === id) setSubOutId(null);
    if (pendingIn === id) setPendingIn(null);
  };

  const boxRows: TableCell[][] = state.players.map((player) => {
    const line = lineFor(state.stats, player.id, state.period);
    const spot = player.position.trim() ? ` · ${player.position.trim()}` : "";
    const shown = player.name.trim() || playerTag(player);
    return [
      player.number ? `#${player.number}` : "—",
      `${player.onCourt ? shown : `${shown} (Bench)`}${spot}`,
      String(points(line)),
      String(line.reb),
      String(line.ast),
      formatMadeAttempts(line.fg2m, line.fg2x),
      formatMadeAttempts(line.fg3m, line.fg3x),
      formatMadeAttempts(line.ftm, line.ftx),
      formatPct(fgMade(line), fgAttempts(line)),
      String(line.stl),
      String(line.blk),
      String(line.to),
    ];
  });
  boxRows.push([
    "",
    "Team Total",
    String(points(viewLine)),
    String(viewLine.reb),
    String(viewLine.ast),
    formatMadeAttempts(viewLine.fg2m, viewLine.fg2x),
    formatMadeAttempts(viewLine.fg3m, viewLine.fg3x),
    formatMadeAttempts(viewLine.ftm, viewLine.ftx),
    formatPct(fgMade(viewLine), fgAttempts(viewLine)),
    String(viewLine.stl),
    String(viewLine.blk),
    String(viewLine.to),
  ]);

  const renderTap = (player: BbPlayer, stat: BbStat, label: string, count: number) => (
    <button
      key={stat}
      type="button"
      className="av-tap"
      disabled={readOnly}
      aria-label={`${label} for ${playerTag(player)}`}
      onClick={() => record(player, stat)}
      style={tapStyle(stat)}
    >
      <span style={{ fontSize: theme.font.body2.fontSize, fontWeight: theme.weight.semibold, lineHeight: 1.1 }}>{label}</span>
      <span style={{ fontFamily: theme.font.mono, fontSize: theme.font.caption.fontSize, color: theme.text.secondary }}>{count}</span>
    </button>
  );

  const renderPlayerStats = (player: BbPlayer) => {
    const line = lineFor(state.stats, player.id, state.period);
    const primary = PRIMARY_STATS.map((item) => renderTap(player, item.key, item.label, line[item.key]));
    const secondary = SECONDARY_STATS.map((item) => renderTap(player, item.key, item.label, line[item.key]));
    return { line, primary, secondary, pts: points(line) };
  };

  const addForm = (
    <div className="bb-add-form">
      <Input label="Jersey #" value={draft.number} onChange={(value) => setDraft((prev) => ({ ...prev, number: value }))} placeholder="12" />
      <Input label="Player name" value={draft.name} onChange={(value) => setDraft((prev) => ({ ...prev, name: value }))} placeholder="Name" />
      <Input label="Position" value={draft.position} onChange={(value) => setDraft((prev) => ({ ...prev, position: value }))} placeholder="Optional" />
      <Button label="Add to court" variant="primary" icon="plus" disabled={courtFull} onClick={() => addPlayer(true)} />
      <Button label="Add to bench" variant="quiet" icon="plus" onClick={() => addPlayer(false)} />
    </div>
  );

  const periodButton = (view: PeriodView) => {
    const active = state.period === view;
    return (
      <button
        key={view}
        type="button"
        onClick={() => setState((prev) => ({ ...prev, period: view }))}
        style={{
          minHeight: 40,
          borderRadius: 8,
          border: `2px solid ${active ? club.primaryColor : club.secondaryColor}`,
          background: active ? club.primaryColor : `${club.secondaryColor}22`,
          color: active ? "#fff" : theme.text.primary,
          fontWeight: active ? 800 : 600,
          fontSize: 13,
          cursor: "pointer",
          padding: "4px 6px",
        }}
      >
        {view === "game" ? "Game" : PERIOD_LABELS[view]}
      </button>
    );
  };

  return (
    <div className="bb-sheet">
      <div className="av-top-section">
        <Section
          heading={`On Court (${onCourt.length} / ${MAX_ON_COURT})`}
          caption={
            readOnly
              ? `Game totals for ${clubName} vs. ${state.opponent}. Pick a quarter to record.`
              : courtFull
                ? `Recording ${PERIOD_LABELS[state.period]}. Court is full. Sub Out opens the bench.`
                : `Recording ${PERIOD_LABELS[state.period]} for ${clubName} vs. ${state.opponent}.`
          }
        >
          {layout !== "phone" ? (
            <div className="av-metrics-wrap bb-scoreboard">
              <div className="bb-score-side">
                <span>Home</span>
                <strong>{clubName}</strong>
                <b>{home}</b>
              </div>
              <div className="bb-score-mid">vs</div>
              <div className="bb-score-side">
                <span>Opponent</span>
                <input
                  aria-label="Opponent"
                  value={state.opponent}
                  onChange={(event) => setState((prev) => ({ ...prev, opponent: event.target.value }))}
                />
                <b>{oppScore}</b>
              </div>
            </div>
          ) : null}

          <div className="av-live-text">
            <Text>
              Home points are 2×2PM + 3×3PM + FTM across every quarter. Opponent buttons add to {readOnly ? "the game" : PERIOD_LABELS[state.period]}.
            </Text>
          </div>

          <div className="av-controls-row">
            {layout === "phone" ? (
              <div className="bb-live-score">
                <span>{clubName}</span>
                <strong>{home}</strong>
                <input
                  aria-label="Opponent"
                  value={state.opponent}
                  onChange={(event) => setState((prev) => ({ ...prev, opponent: event.target.value }))}
                />
                <strong>{oppScore}</strong>
              </div>
            ) : null}
            <div
              className="av-no-print av-set-picker"
              style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr)) minmax(0, 1.2fr)", gap: 6, marginTop: layout === "phone" ? 0 : 14 }}
            >
              {PERIODS.map((id) => periodButton(id))}
              {periodButton("game")}
            </div>
            <div className="bb-opp">
              {[1, 2, 3].map((delta) => (
                <button key={delta} type="button" disabled={readOnly} onClick={() => setState((prev) => applyOpponent(prev, delta))}>
                  +{delta}
                </button>
              ))}
              <button type="button" disabled={readOnly} onClick={() => setState((prev) => applyOpponent(prev, -1))}>
                −1
              </button>
            </div>
            <div className="av-no-print av-undo-wrap" style={{ display: "flex", gap: 6 }}>
              <Button label="Undo" variant="primary" disabled={!last} onClick={() => setState((prev) => undoState(prev))} />
              <Button
                label={readOnly ? "Reset game" : `Reset ${PERIOD_LABELS[state.period]}`}
                variant="quiet"
                icon="refresh"
                onClick={() => setState((prev) => resetView(prev))}
              />
            </div>
          </div>

          {onCourt.length === 0 ? (
            <div className="bb-empty">
              <h3>No players on the court yet</h3>
              {state.players.length === 0 ? (
                <>
                  <p>The roster is empty. Add a name, jersey number, and an optional position, then put them on the court or the bench.</p>
                  {addForm}
                </>
              ) : (
                <p>Court is empty (0/{MAX_ON_COURT}). Move someone up from the bench.</p>
              )}
            </div>
          ) : layout === "cards" ? (
            <div className="bb-cards">
              {onCourt.map((player) => {
                const stats = renderPlayerStats(player);
                const selected = pendingIn !== null;
                return (
                  <article key={player.id} className="bb-card" style={{ borderLeftColor: colorForPlayer(player.id) }}>
                    <header>
                      <div>
                        <strong>
                          <PlayerIdentity
                            number={basketballJerseyNumber(player)}
                            name={player.name}
                            colorIndex={rosterColorIndex(state.players, player.id)}
                          />
                        </strong>
                        {player.position.trim() ? <span>{player.position.trim()}</span> : null}
                      </div>
                      <b>{stats.pts} PTS</b>
                      <button
                        type="button"
                        className={selected ? undefined : "av-sub-out-btn"}
                        onClick={() => onCourtSub(player.id)}
                      >
                        {selected ? "Replace" : "Sub Out"}
                      </button>
                    </header>
                    <p>Everyday</p>
                    <div className="bb-stat-row bb-stat-row-6">{stats.primary}</div>
                    <p>Free throws and defense</p>
                    <div className="bb-stat-row bb-stat-row-5">{stats.secondary}</div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="av-print-scroll av-board-scroll av-no-print">
              <div className="av-board" style={{ minWidth: layout === "phone" ? 0 : 990 }}>
                <div className="av-board-row av-board-header" style={{ ...boardRowStyle, padding: "6px 6px", color: theme.text.secondary, fontSize: 12, fontWeight: 700 }}>
                  <div>On Court ({onCourt.length}/{MAX_ON_COURT})</div>
                  <div style={{ textAlign: "center" }}>Everyday</div>
                  <div style={{ textAlign: "center", borderLeft: `1px solid ${theme.border.subtle}`, paddingLeft: 8 }}>REB AST</div>
                  <div style={{ textAlign: "center", borderLeft: `1px solid ${theme.border.subtle}`, paddingLeft: 8 }}>Free throws</div>
                  <div style={{ textAlign: "center", borderLeft: `1px solid ${theme.border.subtle}`, paddingLeft: 8 }}>Defense</div>
                  <div style={{ textAlign: "right" }}>PTS</div>
                </div>
                {onCourt.map((player) => {
                  const stats = renderPlayerStats(player);
                  const selectedOut = subOutId === player.id;
                  return (
                    <div
                      key={player.id}
                      className="av-board-row"
                      style={{
                        ...boardRowStyle,
                        background: selectedOut ? theme.fill.accentSubtle : `${colorForPlayer(player.id)}1F`,
                        borderLeft: `6px solid ${colorForPlayer(player.id)}`,
                        borderRadius: theme.radius.md,
                        marginBottom: 4,
                      }}
                    >
                      <div>
                        <div className="av-player-label" style={{ fontWeight: 700, fontSize: 14 }}>
                          <PlayerIdentity
                            number={basketballJerseyNumber(player)}
                            name={player.name}
                            colorIndex={rosterColorIndex(state.players, player.id)}
                          />
                        </div>
                        <button
                          type="button"
                          className={pendingIn ? undefined : "av-sub-out-btn bb-board-sub-out"}
                          data-active={selectedOut ? "true" : undefined}
                          onClick={() => onCourtSub(player.id)}
                          style={{ marginTop: 4, fontSize: 12, fontWeight: 700 }}
                        >
                          {pendingIn ? "Replace" : selectedOut ? "Subbing Out" : "Sub Out"}
                        </button>
                      </div>
                      <div className="av-group-4" style={groupGrid(4, false)}>{stats.primary.slice(0, 4)}</div>
                      <div className="av-group-2" style={groupGrid(2, true)}>{stats.primary.slice(4)}</div>
                      <div className="av-group-2" style={groupGrid(2, true)}>{stats.secondary.slice(0, 2)}</div>
                      <div className="av-group-3" style={groupGrid(3, true)}>{stats.secondary.slice(2)}</div>
                      <div>
                        <div style={{ fontFamily: theme.font.mono, fontWeight: 700, textAlign: "right" }}>{stats.pts}</div>
                        <div style={{ fontFamily: theme.font.mono, color: theme.text.tertiary, fontSize: 12, textAlign: "right" }}>PTS</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Section>
      </div>

      <Section
        heading={`Bench (${bench.length})`}
        caption={
          courtFull
            ? "Court is full (5/5). Tap Sub Out on the court, then Sub In here."
            : `Open spot (${onCourt.length}/${MAX_ON_COURT}). Move a bench player onto the court.`
        }
      >
        {bench.length === 0 ? <p className="bb-quiet">Bench is empty.</p> : null}
        <div className="bb-bench">
          {bench.map((player) => {
            const line = lineFor(state.stats, player.id, state.period);
            const waiting = pendingIn === player.id;
            return (
              <div key={player.id} className="bb-bench-row" style={{ borderLeftColor: colorForPlayer(player.id) }}>
                <div>
                  <strong>
                    <PlayerIdentity
                      number={basketballJerseyNumber(player)}
                      name={player.name}
                      colorIndex={rosterColorIndex(state.players, player.id)}
                    />
                  </strong>
                  {player.position.trim() ? <span> {player.position.trim()}</span> : null}
                  <div className="bb-quiet">
                    {points(line)} PTS · {line.reb} REB · {line.ast} AST
                  </div>
                </div>
                <Button
                  label={waiting ? "Selected — pick a player on the court" : courtFull ? "Sub In" : "Move In"}
                  variant={waiting ? "primary" : "quiet"}
                  onClick={() => onBenchSub(player.id)}
                />
              </div>
            );
          })}
        </div>
      </Section>

      <Section
        heading={`Box score — ${PERIOD_LABELS[state.period]}`}
        caption="Player, points, rebounds, assists, shooting, and defense. Team totals sit on the last row."
        actions={
          <div className="av-sheet-actions">
            <Button label="Save PDF" variant="primary" onClick={savePdf} />
            <Button label={copied === "csv" ? "Copied CSV" : "Copy CSV"} variant="quiet" onClick={() => copyText("csv", toCsv(state, clubName))} />
            <Button label="Download CSV" variant="quiet" onClick={() => downloadText("impact-stats-basketball.csv", toCsv(state, clubName), "text/csv")} />
            <Button label={copied === "json" ? "Copied JSON" : "Copy JSON"} variant="quiet" onClick={() => copyText("json", toJson(state, clubName))} />
            <Button label="Download JSON" variant="quiet" onClick={() => downloadText("impact-stats-basketball.json", toJson(state, clubName), "application/json")} />
          </div>
        }
      >
        {pdfNote ? <p className="settings-ok" role="status">{pdfNote}</p> : null}
        {state.players.length === 0 ? <p>Add players and the box score fills in here.</p> : (
          <Table
            columns={["#", "Player", "PTS", "REB", "AST", "2PT", "3PT", "FT", "FG%", "STL", "BLK", "TO"]}
            align={["start", "start", "end", "end", "end", "end", "end", "end", "end", "end", "end", "end"]}
            rows={boxRows}
          />
        )}
        <Metrics
          metrics={[
            { value: formatPct(fgMade(gameLine), fgAttempts(gameLine)), label: "FG%", detail: formatMadeAttempts(fgMade(gameLine), fgAttempts(gameLine) - fgMade(gameLine)) },
            { value: formatPct(gameLine.fg3m, gameLine.fg3m + gameLine.fg3x), label: "3P%", detail: formatMadeAttempts(gameLine.fg3m, gameLine.fg3x) },
            { value: formatPct(gameLine.ftm, gameLine.ftm + gameLine.ftx), label: "FT%", detail: formatMadeAttempts(gameLine.ftm, gameLine.ftx) },
            { value: String(home), label: "Home PTS", detail: `${oppScore} opponent` },
          ]}
        />
        {state.players.length > 0 ? <CodeBlock language="csv">{toCsv(state, clubName)}</CodeBlock> : null}
      </Section>

      <Section
        heading={`Assist Connections — ${PERIOD_LABELS[state.period]}`}
        caption="An Assist logged immediately before a different player's made basket in the same period counts as one connection."
      >
        <ConnectionsList
          items={connectionItems}
          emptyHint="Log an Assist right before a made basket to pair the passer and scorer automatically."
        />
      </Section>

      <Section heading="Roster" caption="Names, jersey numbers, and positions start blank. Fill them in here, add a player, or remove a slot. A new game keeps this roster and clears the stats." collapsible defaultOpen={state.players.length === 0}>
        {state.players.map((player) => (
          <div key={player.id} className="bb-roster-row">
            <Input label="Jersey #" value={player.number} onChange={(value) => updatePlayer(player.id, "number", value)} placeholder="#" />
            <Input label="Player name" value={player.name} onChange={(value) => updatePlayer(player.id, "name", value)} placeholder="Name" />
            <Input label="Position" value={player.position} onChange={(value) => updatePlayer(player.id, "position", value)} placeholder="Optional" />
            <Button label={player.onCourt ? "To bench" : courtFull ? "Court full" : "To court"} variant="quiet" disabled={!player.onCourt && courtFull} onClick={() => move(player.id, !player.onCourt)} />
            <Button label="Remove" variant="quiet" onClick={() => removePlayer(player.id)} />
          </div>
        ))}
        {state.players.length > 0 ? addForm : null}
        <div className="av-sheet-actions">
          <Button label="Save game" variant="primary" onClick={() => saveGame(false)} />
          <Button label="New game" variant="quiet" onClick={() => saveGame(true)} />
          <label className="av-file-btn">
            Import JSON
            <input
              type="file"
              accept=".json,application/json"
              aria-label="Import basketball JSON"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const text = typeof reader.result === "string" ? reader.result : "";
                  const parsed = fromJson(text);
                  if ("error" in parsed) {
                    setImportError(parsed.error);
                    return;
                  }
                  setImportError(null);
                  setState(parsed.state);
                  setPdfNote("Basketball sheet imported.");
                };
                reader.readAsText(file);
              }}
            />
          </label>
        </div>
        {importError ? <p className="settings-error">{importError}</p> : null}
      </Section>

      <Section heading="Game history" caption="Saved on this device, separate from volleyball matches." collapsible defaultOpen={false}>
        {games.length === 0 ? <p>No basketball games saved yet. Save game or start a new game to keep a copy here.</p> : (
          <ul className="history-list">
            {[...games].reverse().map((game) => (
              <li key={game.id}>
                <span>{game.label} · {game.home}-{game.opponentScore}</span>
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => {
                    setState({
                      opponent: game.opponent,
                      period: "game",
                      opponentByPeriod: { ...game.opponentByPeriod },
                      players: game.players.map((player) => ({ ...player })),
                      stats: PERIODS.reduce((acc, id) => {
                        acc[id] = { ...game.stats[id] };
                        return acc;
                      }, { q1: {}, q2: {}, q3: {}, q4: {}, ot: {} }),
                      history: [],
                    });
                    setPdfNote(`Loaded ${game.label}.`);
                  }}
                >
                  Load
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {subOutPlayer ? (
        <div className="av-modal-back" role="presentation" onClick={() => setSubOutId(null)}>
          <div
            className="av-modal av-sub-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bb-sub-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="bb-sub-title">Choose a sub</h2>
            <p>
              Sub out{" "}
              <PlayerIdentity
                number={basketballJerseyNumber(subOutPlayer)}
                name={subOutPlayer.name}
                colorIndex={rosterColorIndex(state.players, subOutPlayer.id)}
              />
              . Pick who comes in.
            </p>
            <ul className="sub-list">
              {bench.map((player) => (
                <li key={player.id}>
                  <span>
                    <PlayerIdentity
                      number={basketballJerseyNumber(player)}
                      name={player.name}
                      colorIndex={rosterColorIndex(state.players, player.id)}
                    />
                    {player.position.trim() ? ` · ${player.position.trim()}` : ""}
                  </span>
                  <button type="button" className="btn btn-primary" onClick={() => swap(subOutPlayer.id, player.id)}>
                    Sub In
                  </button>
                </li>
              ))}
            </ul>
            <div className="av-sheet-actions">
              <button type="button" className="btn btn-quiet av-sub-out-confirm" onClick={() => { move(subOutPlayer.id, false); setSubOutId(null); }}>
                Just Sub Out
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => setSubOutId(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
