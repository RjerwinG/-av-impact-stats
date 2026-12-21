import assert from "node:assert/strict";
import { DEFAULT_PLAYERS } from "../src/App";
import {
  DEFAULT_BB_PLAYERS,
  MAX_ON_COURT,
  PRIMARY_STATS,
  SECONDARY_STATS,
  applyOpponent,
  applyStat,
  assistConnections,
  clearedSheet,
  freshState,
  fromJson,
  homePoints,
  formatMadeAttempts,
  formatPct,
  fgAttempts,
  fgMade,
  loadState,
  basketballJerseyNumber,
  playerTag,
  points,
  resetView,
  sanitizeState,
  sheetHasActivity,
  teamLine,
  toCsv,
  toJson,
  undoState,
  type BbPlayer,
} from "../src/basketball";
import { NEON_JERSEY_BLUE, NEON_JERSEY_GREEN, neonJerseyColor, rosterColorIndex } from "../src/jersey";
import { buildStatPdf } from "../src/savePdf";

assert.equal(DEFAULT_PLAYERS.length, 11);
assert.equal(DEFAULT_PLAYERS[0].name, "Rae Garcia");
assert.equal(DEFAULT_BB_PLAYERS.length, 10);
assert.equal(DEFAULT_BB_PLAYERS.filter((player) => player.onCourt).length, 5);
assert.equal(DEFAULT_BB_PLAYERS.filter((player) => !player.onCourt).length, 5);
assert.ok(
  DEFAULT_BB_PLAYERS.every((player) => player.name === "" && player.number === "" && player.position === ""),
  "default basketball slots should stay blank"
);
assert.equal(playerTag(DEFAULT_BB_PLAYERS[0]), "#1");
assert.equal(playerTag(DEFAULT_BB_PLAYERS[4]), "#5");
assert.equal(playerTag(DEFAULT_BB_PLAYERS[5]), "#6");
assert.equal(playerTag(DEFAULT_BB_PLAYERS[9]), "#10");
assert.equal(playerTag({ ...DEFAULT_BB_PLAYERS[0], number: "4", name: "Avery" }), "#4 Avery");
assert.equal(basketballJerseyNumber(DEFAULT_BB_PLAYERS[0]), "1");
assert.equal(basketballJerseyNumber(DEFAULT_BB_PLAYERS[9]), "10");
assert.equal(basketballJerseyNumber({ ...DEFAULT_BB_PLAYERS[0], number: "4", name: "Avery" }), "4");
assert.equal(basketballJerseyNumber({ ...DEFAULT_BB_PLAYERS[0], name: "Avery" }), "");
assert.equal(neonJerseyColor(rosterColorIndex(DEFAULT_BB_PLAYERS, "bb-slot-1")), NEON_JERSEY_GREEN);
assert.equal(neonJerseyColor(rosterColorIndex(DEFAULT_BB_PLAYERS, "bb-slot-2")), NEON_JERSEY_BLUE);
assert.equal(neonJerseyColor(rosterColorIndex(DEFAULT_BB_PLAYERS, "bb-slot-5")), NEON_JERSEY_GREEN);
assert.equal(neonJerseyColor(rosterColorIndex(DEFAULT_BB_PLAYERS, "bb-slot-6")), NEON_JERSEY_BLUE);
assert.equal(neonJerseyColor(rosterColorIndex(DEFAULT_BB_PLAYERS, "bb-slot-10")), NEON_JERSEY_BLUE);
const fresh = freshState();
assert.equal(fresh.players.length, 10);
assert.notEqual(fresh.players[0], DEFAULT_BB_PLAYERS[0]);
assert.equal(MAX_ON_COURT, 5);
assert.deepEqual(PRIMARY_STATS.map((item) => item.label), ["+2", "2×", "+3", "3×", "REB", "AST"]);
assert.deepEqual(SECONDARY_STATS.map((item) => item.label), ["FT+", "FT×", "STL", "BLK", "TO"]);

const player: BbPlayer = { id: "b1", number: "4", name: "Alex", position: "G", onCourt: true };
let state = freshState();
state = { ...state, players: [player] };
state = applyStat(state, player, "fg2m");
state = applyStat(state, player, "fg2m");
state = applyStat(state, player, "fg2x");
state = applyStat(state, player, "fg3m");
state = applyStat(state, player, "ftm");
state = applyStat(state, player, "reb");
state = applyStat(state, player, "ast");
assert.equal(points(state.stats.q1.b1), 2 * 2 + 3 + 1);
assert.equal(homePoints(state.stats, state.players), 8);
assert.equal(formatMadeAttempts(2, 1), "2-3");
assert.equal(formatPct(fgMade(state.stats.q1.b1), fgAttempts(state.stats.q1.b1)), "75%");
assert.equal(formatPct(0, 0), "—");

state = applyOpponent(state, 2);
state = applyOpponent(state, -1);
assert.equal(state.opponentByPeriod.q1, 1);
state = applyOpponent({ ...state, period: "q1", opponentByPeriod: { ...state.opponentByPeriod, q1: 0 } }, -1);
assert.equal(state.opponentByPeriod.q1, 0);

state = freshState();
state = { ...state, players: [player] };
state = applyStat(state, player, "fg3m");
state = applyOpponent(state, 3);
state = undoState(state);
assert.equal(state.opponentByPeriod.q1, 0);
state = undoState(state);
assert.equal(state.stats.q1.b1.fg3m, 0);
assert.equal(sheetHasActivity(state), false);

state = applyStat(freshState(), player, "stl");
state = { ...state, players: [player], period: "q2" };
state = applyStat(state, player, "blk");
const reset = resetView(state);
assert.equal(reset.stats.q2.b1, undefined);
assert.equal(reset.stats.q1.b1.stl, 1);
const kept = { ...state, period: "q1" as const };
assert.equal(resetView(kept).stats.q2.b1.blk, 1);
const cleared = clearedSheet({ ...state, players: [player] });
assert.equal(cleared.players.length, 1);
assert.equal(sheetHasActivity(cleared), false);

const dirty = sanitizeState({
  players: [
    { id: "x", name: "  ", number: "", onCourt: true },
    { id: "y", number: "12", name: "Riley", position: "F", onCourt: true },
  ],
  stats: { q1: { y: { fg2m: 2, reb: -3, nope: 9 } } },
});
assert.equal(dirty.players.length, 2);
assert.equal(dirty.players[0].name, "");
assert.equal(dirty.players[1].name, "Riley");
assert.equal(dirty.stats.q1.y.fg2m, 2);
assert.equal(dirty.stats.q1.y.reb, 0);
const blankKept = sanitizeState({ players: DEFAULT_BB_PLAYERS });
assert.equal(blankKept.players.length, 10);
assert.equal(blankKept.players.filter((player) => player.onCourt).length, 5);
assert.ok(blankKept.players.every((player) => player.name === "" && player.number === ""));
assert.equal(sanitizeState(null).players.length, 10);
assert.equal(sanitizeState({ players: [] }).players.length, 0);
const upgraded = loadState({
  getItem: () =>
    JSON.stringify({
      opponent: "North",
      period: "q2",
      players: [],
      opponentByPeriod: { q1: 0, q2: 0, q3: 0, q4: 0, ot: 0 },
      stats: { q1: {}, q2: {}, q3: {}, q4: {}, ot: {} },
      history: [],
    }),
});
assert.equal(upgraded.players.length, 10);
assert.equal(upgraded.opponent, "North");
assert.equal(upgraded.period, "q2");
const scoredEmpty = loadState({
  getItem: () =>
    JSON.stringify({
      players: [],
      opponentByPeriod: { q1: 2, q2: 0, q3: 0, q4: 0, ot: 0 },
      history: [],
    }),
});
assert.equal(scoredEmpty.players.length, 0);

const csv = toCsv({ ...freshState(), players: dirty.players, stats: dirty.stats, opponent: "North" }, "Home Club");
assert.ok(csv.includes("Player,#,Pos,Status,PTS,REB,AST,2PT,3PT,FT,FG%,STL,BLK,TO"));
assert.ok(csv.includes("Riley"));
assert.ok(csv.startsWith("# Home Club vs. North"));
const round = fromJson(toJson({ ...freshState(), players: [player] }, "Home Club"));
assert.ok("state" in round);
if ("state" in round) assert.equal(round.state.players[0].name, "Alex");
assert.ok("error" in fromJson("{"));
assert.equal(teamLine(dirty.stats, dirty.players, "game").fg2m, 2);

const pdf = buildStatPdf({
  filename: "impact-stats-basketball-north.pdf",
  sportLabel: "Basketball",
  clubName: "Home Club",
  opponent: "North",
  score: "8 - 1",
  primaryColor: "#E36A12",
  secondaryColor: "#10243F",
  tables: [{ title: "Game box score", columns: ["Player", "PTS"], rows: [["Alex", "8"], ["Team Total", "8"]] }],
  notes: ["FG% 75%"],
});
const raw = Buffer.from(pdf.output("arraybuffer")).toString("latin1");
assert.ok(raw.startsWith("%PDF"));
assert.ok(raw.includes("Impact Stats"));
assert.ok(raw.includes("Home Club"));
assert.ok(raw.includes("Score  8 - 1"));
assert.ok(raw.includes("Alex"));

const passer: BbPlayer = { id: "b4", number: "4", name: "Bailey", position: "G", onCourt: true };
const scorer: BbPlayer = { id: "b3", number: "3", name: "Khloe", position: "F", onCourt: true };
let linked = freshState();
linked = { ...linked, players: [passer, scorer] };
linked = applyStat(linked, passer, "ast");
linked = applyStat(linked, scorer, "fg2m");
assert.deepEqual(assistConnections(linked.history, "q1"), [
  { fromId: "b4", toId: "b3", count: 1, twoMade: 1, threeMade: 0 },
]);
linked = applyStat(linked, passer, "ast");
linked = applyStat(linked, scorer, "fg3m");
assert.deepEqual(assistConnections(linked.history, "game"), [
  { fromId: "b4", toId: "b3", count: 2, twoMade: 1, threeMade: 1 },
]);
linked = undoState(linked);
assert.deepEqual(assistConnections(linked.history, "q1"), [
  { fromId: "b4", toId: "b3", count: 1, twoMade: 1, threeMade: 0 },
]);
linked = applyStat(linked, scorer, "fg3m");
linked = { ...linked, period: "q2" };
linked = applyStat(linked, passer, "ast");
linked = applyStat(linked, scorer, "fg2m");
assert.equal(assistConnections(linked.history, "q1")[0]?.count, 2);
assert.equal(assistConnections(linked.history, "q2")[0]?.count, 1);
assert.equal(assistConnections(linked.history, "game")[0]?.count, 3);
const samePlayer = applyStat(applyStat({ ...freshState(), players: [passer] }, passer, "ast"), passer, "fg2m");
assert.equal(assistConnections(samePlayer.history, "game").length, 0);
const broken = applyStat(applyStat(applyStat({ ...freshState(), players: [passer, scorer] }, passer, "ast"), scorer, "reb"), scorer, "fg2m");
assert.equal(assistConnections(broken.history, "q1").length, 0);
const crossed = applyStat({ ...applyStat({ ...freshState(), players: [passer, scorer], period: "q1" }, passer, "ast"), period: "q2" }, scorer, "fg2m");
assert.equal(assistConnections(crossed.history, "game").length, 0);
const resetQ2 = resetView({ ...linked, period: "q2" });
assert.equal(assistConnections(resetQ2.history, "q2").length, 0);
assert.equal(assistConnections(resetQ2.history, "q1")[0]?.count, 2);
assert.equal(assistConnections(resetView({ ...linked, period: "game" }).history, "game").length, 0);

const connectionPdf = buildStatPdf({
  filename: "impact-stats-basketball-north.pdf",
  sportLabel: "Basketball",
  clubName: "Home Club",
  opponent: "North",
  score: "8 - 1",
  primaryColor: "#E36A12",
  secondaryColor: "#10243F",
  tables: [
    { title: "Game box score", columns: ["Player", "PTS"], rows: [["Alex", "8"], ["Team Total", "8"]] },
    {
      title: "Assist Connections",
      columns: ["Passer -> Scorer", "2PT", "3PT", "Total"],
      rows: [["#4 Bailey -> #3 Khloe", "1", "1", "2"]],
      emphasizeLastRow: false,
    },
  ],
});
const connectionRaw = Buffer.from(connectionPdf.output("arraybuffer")).toString("latin1");
assert.ok(connectionRaw.includes("Assist Connections"));
assert.ok(connectionRaw.includes("#4 Bailey"));

console.log("basketball checks passed");
