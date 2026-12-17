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
  loadState,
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
import { buildStatPdf } from "../src/savePdf";

assert.equal(DEFAULT_PLAYERS.length, 11);
assert.equal(DEFAULT_PLAYERS[0].name, "Mikaela Rae Garcia");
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

console.log("basketball checks passed");
