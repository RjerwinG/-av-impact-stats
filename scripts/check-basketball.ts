import assert from "node:assert/strict";
import { DEFAULT_PLAYERS } from "../src/App";
import {
  DEFAULT_BB_PLAYERS,
  MAX_ON_COURT,
  PRIMARY_STATS,
  SECONDARY_STATS,
  applyOpponent,
  applyStat,
  clearedSheet,
  freshState,
  fromJson,
  homePoints,
  formatMadeAttempts,
  formatPct,
  fgAttempts,
  fgMade,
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
import { buildStatPdf } from "../src/savePdf";

assert.equal(DEFAULT_PLAYERS.length, 11);
assert.equal(DEFAULT_PLAYERS[0].name, "Mikaela Rae Garcia");
assert.deepEqual(DEFAULT_BB_PLAYERS, []);
assert.equal(freshState().players.length, 0);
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
assert.equal(dirty.players.length, 1);
assert.equal(dirty.players[0].name, "Riley");
assert.equal(dirty.stats.q1.y.fg2m, 2);
assert.equal(dirty.stats.q1.y.reb, 0);
assert.deepEqual(sanitizeState(null).players, []);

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

console.log("basketball checks passed");
