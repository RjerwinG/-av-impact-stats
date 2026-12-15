import assert from "node:assert/strict";
import {
  DEFAULT_PLAYERS,
  PLAYER_COLORS,
  SET_COLORS,
  STORAGE_KEY,
  formatHitPct,
  formatPassRating,
  formatServePct,
  hitPctTone,
  parseVoice,
  receiveAttempts,
  receivePoints,
  sanitizeHistory,
  sanitizeLine,
  totalAttempts,
  voiceReceivePrompt,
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
const receiveLine = (partial: Record<string, number>) =>
  sanitizeLine({
    kills: 0,
    errors: 0,
    inPlay: 0,
    assists: 0,
    digs: 0,
    blocks: 0,
    sr: 0,
    sr3: 0,
    sr2: 0,
    sr1: 0,
    sre: 0,
    aces: 0,
    serveInPlay: 0,
    serveErrors: 0,
    ...partial,
  });

assert.equal(formatPassRating(receiveLine({})), "-");
assert.equal(receiveAttempts(receiveLine({ sr3: 1, sr2: 1, sr1: 1, sre: 1 })), 4);
assert.equal(receivePoints(receiveLine({ sr3: 1, sr2: 1, sr1: 1, sre: 1 })), 6);
assert.equal(formatPassRating(receiveLine({ sr3: 1 })), "3.00");
assert.equal(formatPassRating(receiveLine({ sr2: 1 })), "2.00");
assert.equal(formatPassRating(receiveLine({ sr1: 1 })), "1.00");
assert.equal(formatPassRating(receiveLine({ sre: 1 })), "0.00");
assert.equal(formatPassRating(receiveLine({ sr3: 1, sr2: 1, sr1: 1 })), "2.00");
assert.equal(formatPassRating(receiveLine({ sr3: 1, sre: 1 })), "1.50");
assert.equal(formatPassRating(receiveLine({ sr3: 2, sr1: 1 })), "2.33");
assert.equal(formatPassRating(receiveLine({ sr: 4 })), "-");
assert.equal(formatPassRating(receiveLine({ sr: 4, sr2: 1 })), "2.00");
assert.equal(receiveAttempts(receiveLine({ sr: 9, sr3: 1, sre: 1 })), 2);

const migrated = sanitizeLine({ kills: 2, errors: 1, sr: 4, sre: 1, digs: 3, assists: 5 });
assert.equal(migrated.kills, 2);
assert.equal(migrated.errors, 1);
assert.equal(migrated.digs, 3);
assert.equal(migrated.assists, 5);
assert.equal(migrated.sr, 4);
assert.equal(migrated.sr3, 0);
assert.equal(migrated.sr2, 0);
assert.equal(migrated.sr1, 0);
assert.equal(migrated.sre, 1);
assert.equal(formatPassRating(migrated), "0.00");
assert.equal(sanitizeLine({ sr: "4", sr3: Number.NaN, kills: -1, blocks: 2 }).blocks, 2);
assert.equal(sanitizeLine({ sr: "4", kills: -1 }).sr, 0);
assert.equal(sanitizeLine(null).sr3, 0);
assert.equal(
  sanitizeHistory([{ setId: "set1", playerId: "p1", stat: "sr", playerLabel: "#1 Mikaela Rae Garcia" }]).length,
  1
);
assert.equal(
  sanitizeHistory([{ setId: "set1", playerId: "p1", stat: "sr3", playerLabel: "#1 Mikaela Rae Garcia" }]).length,
  1
);
assert.equal(
  sanitizeHistory([{ setId: "set1", playerId: "p1", stat: "nope", playerLabel: "x" }]).length,
  0
);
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
    sr3: 0,
    sr2: 0,
    sr1: 0,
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
assert.deepEqual(heard("Brenna pass"), []);
assert.equal(voiceReceivePrompt("Brenna pass"), true);
assert.equal(voiceReceivePrompt("Bailey receive"), true);
assert.equal(voiceReceivePrompt("serve receive"), true);
assert.equal(voiceReceivePrompt("Mikey pass three"), false);
assert.equal(voiceReceivePrompt("Bailey serve receive error"), false);
assert.deepEqual(heard("Mikey pass three"), ["p1:sr3"]);
assert.deepEqual(heard("Khloe receive two"), ["p3:sr2"]);
assert.deepEqual(heard("eight pass one"), ["p8:sr1"]);
assert.deepEqual(heard("pass three"), []);
assert.deepEqual(heard("Brenna pass"), []);
assert.deepEqual(heard("5 pass 2"), ["p5:sr2"]);
assert.deepEqual(heard("Aubrey serve in"), ["p6:serveInPlay"]);
assert.deepEqual(heard("Carine serve error"), ["p10:serveErrors"]);
assert.deepEqual(heard("Maddie dig"), ["p21:digs"]);
assert.deepEqual(heard("ace Natalia"), ["p77:aces"]);
assert.deepEqual(heard("Mikey kill Khloe dig"), ["p1:kills", "p3:digs"]);
assert.deepEqual(heard("noise"), []);

console.log("logic checks passed");
