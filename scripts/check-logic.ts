import assert from "node:assert/strict";
import {
  DEFAULT_PLAYERS,
  PLAYER_COLORS,
  SET_COLORS,
  STORAGE_KEY,
  formatHitPct,
  formatServePct,
  formatSrPct,
  hitPctTone,
  parseVoice,
  totalAttempts,
} from "../src/App";

assert.equal(STORAGE_KEY, "av-impact-stats-v1");
assert.equal(DEFAULT_PLAYERS.length, 11);
assert.deepEqual(
  DEFAULT_PLAYERS.map((player) => player.id),
  ["p1", "p2", "p3", "p4", "p5", "p6", "p8", "p10", "p21", "p22", "p77"]
);
assert.deepEqual(
  DEFAULT_PLAYERS.map((player) => player.number),
  ["1", "2", "3", "4", "5", "6", "8", "10", "21", "22", "77"]
);
assert.deepEqual(
  DEFAULT_PLAYERS.map((player) => player.onCourt),
  [true, true, true, true, true, true, false, false, false, false, false]
);
assert.equal(DEFAULT_PLAYERS[0].name, "Mikaela Rae Garcia");
assert.equal(DEFAULT_PLAYERS[1].name, "Sa\u2019mya Ritchie");
assert.equal(DEFAULT_PLAYERS[2].name, "Khloe Holeman");
assert.equal(DEFAULT_PLAYERS[3].name, "Bailey Lewis");
assert.equal(DEFAULT_PLAYERS[4].name, "Brenna McBryde");
assert.equal(DEFAULT_PLAYERS[5].name, "Aubrey Haubruge");
assert.equal(DEFAULT_PLAYERS[6].name, "Leila Parkhurst");
assert.equal(DEFAULT_PLAYERS[7].name, "Carine Chikwelu");
assert.equal(DEFAULT_PLAYERS[8].name, "Madison Rothgery");
assert.equal(DEFAULT_PLAYERS[9].name, "Kaci Burton");
assert.equal(DEFAULT_PLAYERS[10].name, "Natalia Serrano");

assert.deepEqual(SET_COLORS, {
  set1: "#2563EB",
  set2: "#16A34A",
  set3: "#EA580C",
  set4: "#9333EA",
  set5: "#DC2626",
  match: "#334155",
});
assert.deepEqual(PLAYER_COLORS, [
  "#E53935",
  "#1E88E5",
  "#43A047",
  "#FB8C00",
  "#8E24AA",
  "#00ACC1",
  "#F4C20D",
  "#D81B60",
  "#6D4C41",
  "#3949AB",
  "#7CB342",
  "#546E7A",
]);

assert.equal(formatHitPct(0, 0, 0), ".000");
assert.equal(formatHitPct(1, 0, 1), "1.000");
assert.equal(formatHitPct(5, 2, 10), ".300");
assert.equal(formatHitPct(1, 4, 10), "-.300");
assert.equal(formatHitPct(3, 1, 4), ".500");
assert.equal(formatSrPct(0, 0), "-");
assert.equal(formatSrPct(1, 1), "50%");
assert.equal(formatSrPct(2, 1), "67%");
assert.equal(formatServePct(0, 0, 0), "\u2014");
assert.equal(formatServePct(1, 1, 0), "100%");
assert.equal(formatServePct(1, 1, 2), "50%");
assert.equal(hitPctTone(1, 0, 2), undefined);
assert.equal(hitPctTone(3, 0, 3), "success");
assert.equal(hitPctTone(0, 3, 3), "danger");
assert.equal(hitPctTone(1, 1, 4), undefined);
assert.equal(
  totalAttempts({
    kills: 1,
    errors: 2,
    inPlay: 3,
    assists: 0,
    digs: 0,
    blocks: 0,
    sr: 0,
    sre: 0,
    aces: 0,
    serveInPlay: 0,
    serveErrors: 0,
  }),
  6
);

function heard(text: string): string[] {
  return parseVoice(text, DEFAULT_PLAYERS).map((hit) => `${hit.player.id}:${hit.key}`);
}

assert.deepEqual(heard("Mikey ace"), ["p1:aces"]);
assert.deepEqual(heard("Khloe kill"), ["p3:kills"]);
assert.deepEqual(heard("Bailey serve receive error"), ["p4:sre"]);
assert.deepEqual(heard("eight dig"), ["p8:digs"]);
assert.deepEqual(heard("21 block"), ["p21:blocks"]);
assert.deepEqual(heard("twenty two assist"), ["p22:assists"]);
assert.deepEqual(heard("seventy seven ace"), ["p77:aces"]);
assert.deepEqual(heard("Samya attack error"), ["p2:errors"]);
assert.deepEqual(heard("Brenna pass"), ["p5:sr"]);
assert.deepEqual(heard("Aubrey serve in"), ["p6:serveInPlay"]);
assert.deepEqual(heard("Carine serve error"), ["p10:serveErrors"]);
assert.deepEqual(heard("Maddie dig"), ["p21:digs"]);
assert.deepEqual(heard("ace Natalia"), ["p77:aces"]);
assert.deepEqual(heard("Mikey kill Khloe dig"), ["p1:kills", "p3:digs"]);
assert.deepEqual(heard("noise"), []);

console.log("logic checks passed");
