import assert from "node:assert/strict";
import { countSwears } from "../src/swears";
import { buildStatPdf, pdfFilename, safePdfFilename, shouldShareStatPdf } from "../src/savePdf";
import {
  DEFAULT_PLAYERS,
  PLAYER_COLORS,
  SET_COLORS,
  STORAGE_KEY,
  formatBlockDelta,
  formatBlockTotal,
  formatHitPct,
  formatPassRating,
  formatServePct,
  hitPctTone,
  ERROR_ALIAS_PHRASES,
  VOICE_NICKNAMES,
  applyCallsToStats,
  parseVoice,
  volleyballConnections,
  resetSheet,
  receiveAttempts,
  receivePoints,
  sanitizeHistory,
  sanitizeLine,
  sanitizeScores,
  createEmptyScores,
  bumpSetScore,
  setsWon,
  hasRecordedScore,
  formatMatchScoreLine,
  setWinProbability,
  matchWinProbability,
  opponentWinProbability,
  dualWinProbabilityLabel,
  totalAttempts,
  voiceHeardLine,
  voiceNeedNumber,
  voiceReceivePrompt,
  formatOnCourtName,
  migrateSavedPlayers,
} from "../src/App";
import { NEON_JERSEY_BLUE, NEON_JERSEY_COLORS, NEON_JERSEY_GREEN, neonJerseyColor, rosterColorIndex } from "../src/jersey";
import { normalizePositionCode } from "../src/positionCode";
import {
  bringLiberoIn,
  cyclePlayerPosition,
  designateLibero,
  positionOf,
  replaceInRotation,
  restoreStartingLineup,
  rotateOnce,
  sanitizeRotation,
  sanitizeStartingRotations,
  servingPlayerId,
  takeLiberoOut,
} from "../src/rotation";

assert.equal(STORAGE_KEY, "av-impact-stats-v1");
assert.deepEqual([...NEON_JERSEY_COLORS], [NEON_JERSEY_GREEN, NEON_JERSEY_BLUE]);
assert.equal(NEON_JERSEY_GREEN, "#39FF14");
assert.equal(NEON_JERSEY_BLUE, "#00E5FF");
assert.equal(neonJerseyColor(0), NEON_JERSEY_GREEN);
assert.equal(neonJerseyColor(1), NEON_JERSEY_BLUE);
assert.equal(neonJerseyColor(2), NEON_JERSEY_GREEN);
assert.equal(neonJerseyColor(3), NEON_JERSEY_BLUE);
assert.equal(neonJerseyColor(4), NEON_JERSEY_GREEN);
assert.equal(neonJerseyColor(5), NEON_JERSEY_BLUE);
assert.equal(neonJerseyColor(6), NEON_JERSEY_GREEN);
assert.equal(rosterColorIndex(DEFAULT_PLAYERS, "p1"), 0);
assert.equal(rosterColorIndex(DEFAULT_PLAYERS, "p2"), 1);
assert.equal(rosterColorIndex(DEFAULT_PLAYERS, "p6"), 5);
assert.equal(rosterColorIndex(DEFAULT_PLAYERS, "p8"), 6);
assert.equal(neonJerseyColor(rosterColorIndex(DEFAULT_PLAYERS, "p1")), NEON_JERSEY_GREEN);
assert.equal(neonJerseyColor(rosterColorIndex(DEFAULT_PLAYERS, "p2")), NEON_JERSEY_BLUE);
assert.equal(neonJerseyColor(rosterColorIndex(DEFAULT_PLAYERS, "p6")), NEON_JERSEY_BLUE);
assert.equal(neonJerseyColor(rosterColorIndex(DEFAULT_PLAYERS, "p8")), NEON_JERSEY_GREEN);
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
assert.equal(DEFAULT_PLAYERS[0].name, "Rae Garcia");
assert.equal(formatOnCourtName("Mikaela Rae Garcia"), "Mikaela G.");
assert.equal(formatOnCourtName("Khloe Holley"), "Khloe H.");
assert.equal(formatOnCourtName("Sa'mya Russell"), "Sa'mya R.");
assert.equal(formatOnCourtName("Rae Garcia"), "Rae G.");
assert.equal(formatOnCourtName("Khloe"), "Khloe");
assert.equal(formatOnCourtName(""), "");
assert.equal(formatOnCourtName("  Khloe   Holley  "), "Khloe H.");
assert.equal(formatOnCourtName("  Rae  "), "Rae");
assert.deepEqual(VOICE_NICKNAMES.p1.includes("rae"), true);
assert.deepEqual(VOICE_NICKNAMES.p1.includes("mikaela"), true);
assert.deepEqual(VOICE_NICKNAMES.p1.includes("mikey"), true);
assert.equal(
  migrateSavedPlayers([
    { id: "p1", number: "1", name: "Mikaela Rae Garcia", onCourt: true },
    { id: "p2", number: "2", name: "Sa\u2019mya Ritchie", onCourt: true },
  ])[0].name,
  "Rae Garcia"
);
assert.equal(
  migrateSavedPlayers([{ id: "custom-1", number: "1", name: "Mikaela Rae Garcia", onCourt: true }])[0].name,
  "Rae Garcia"
);
assert.equal(
  migrateSavedPlayers([{ id: "p1", number: "1", name: "Custom Name", onCourt: true }])[0].name,
  "Custom Name"
);
assert.equal(
  migrateSavedPlayers([{ id: "p1", number: "1", name: "Rae Garcia", onCourt: true }])[0].name,
  "Rae Garcia"
);
assert.equal(
  migrateSavedPlayers([{ id: "p1", number: "1", name: "Rae Garcia", onCourt: true }])[0].positionCode,
  ""
);
assert.equal(normalizePositionCode(" oh "), "OH");
assert.equal(normalizePositionCode("libero!"), "LIBERO");
assert.equal(normalizePositionCode(undefined), "");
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
    blockErrors: 0,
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
const keptBlocks = sanitizeLine({ blocks: 4, blockError: 9, kills: 1, digs: 2 });
assert.equal(keptBlocks.blocks, 4);
assert.equal(keptBlocks.blockErrors, 0);
assert.equal(keptBlocks.kills, 1);
assert.equal(keptBlocks.digs, 2);
assert.equal(formatBlockDelta(keptBlocks), "+4");
assert.equal(formatBlockDelta(sanitizeLine({ blocks: 2, blockErrors: 1 })), "+1");
assert.equal(formatBlockDelta(sanitizeLine({ blocks: 1, blockErrors: 1 })), "0");
assert.equal(formatBlockDelta(sanitizeLine({ blocks: 1, blockErrors: 2 })), "\u22121");
assert.equal(formatBlockDelta(sanitizeLine({})), "0");
assert.equal(keptBlocks.blockAssists, 0);
assert.equal(formatBlockTotal(sanitizeLine({ blocks: 1, blockAssists: 1 })), "1.5");
assert.equal(formatBlockTotal(sanitizeLine({ blocks: 2, blockAssists: 2 })), "3");
assert.equal(formatBlockDelta(sanitizeLine({ blocks: 1, blockAssists: 1 })), "+1.5");
assert.equal(formatBlockDelta(sanitizeLine({ blocks: 1, blockAssists: 1, blockErrors: 1 })), "+0.5");
assert.equal(formatBlockDelta(sanitizeLine({ blockAssists: 1, blockErrors: 1 })), "\u22120.5");
assert.equal(formatBlockDelta(sanitizeLine({ blocks: 0, blockAssists: 0, blockErrors: 0 })), "0");
assert.equal(sanitizeLine({ sr: "4", kills: -1 }).sr, 0);
assert.equal(sanitizeLine(null).sr3, 0);
assert.equal(
  sanitizeHistory([{ setId: "set1", playerId: "p1", stat: "sr", playerLabel: "#1 Rae Garcia" }]).length,
  1
);
assert.equal(
  sanitizeHistory([{ setId: "set1", playerId: "p1", stat: "sr3", playerLabel: "#1 Rae Garcia" }]).length,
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
    blockErrors: 0,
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
assert.equal(voiceNeedNumber("21 block"), null);
assert.deepEqual(heard("Samaya block"), ["p2:blocks"]);
assert.deepEqual(heard("Sa'mya block"), ["p2:blocks"]);
assert.deepEqual(heard("Mikaela assist"), ["p1:assists"]);
assert.deepEqual(heard("Carine kill"), ["p10:kills"]);
assert.deepEqual(heard("21 block plus one"), ["p21:blocks"]);
assert.deepEqual(heard("21 block error"), ["p21:blockErrors"]);
assert.deepEqual(heard("Madison block +1"), ["p21:blocks"]);
assert.deepEqual(heard("Madison block -1"), ["p21:blockErrors"]);
assert.deepEqual(heard("number 4 block 1"), ["p4:blocks"]);
assert.deepEqual(heard("number four blk plus one"), ["p4:blocks"]);
assert.deepEqual(heard("number for block minus one"), ["p4:blockErrors"]);
assert.deepEqual(heard("Bailey block won"), ["p4:blocks"]);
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
assert.deepEqual(heard("1 pass three"), ["p1:sr3"]);
assert.deepEqual(heard("Khloe receive won"), ["p3:sr1"]);
assert.deepEqual(heard("4 pass to"), ["p4:sr2"]);
assert.deepEqual(heard("4 pass too"), ["p4:sr2"]);
assert.deepEqual(heard("Mikaela reception 3"), ["p1:sr3"]);
assert.deepEqual(heard("Garcia receive 3"), ["p1:sr3"]);
assert.deepEqual(heard("Khloe receive zero"), ["p3:sre"]);
assert.deepEqual(heard("Khloe receive 0"), ["p3:sre"]);
assert.deepEqual(heard("number 4 receive two"), ["p4:sr2"]);
assert.equal(voiceNeedNumber("Brenna reception"), "receive");
assert.equal(voiceNeedNumber("Bailey blk"), null);
assert.equal(voiceNeedNumber("Bailey block two"), "block");
assert.equal(
  voiceHeardLine(parseVoice("1 pass three", DEFAULT_PLAYERS)),
  "Heard: #1 Rae – Receive 3"
);
assert.equal(
  voiceHeardLine(parseVoice("four block minus one", DEFAULT_PLAYERS)),
  "Heard: #4 Bailey – Block \u22121"
);
assert.equal(
  voiceHeardLine(parseVoice("number for block plus 1", DEFAULT_PLAYERS)),
  "Heard: #4 Bailey – Block +1"
);
assert.deepEqual(heard("Aubrey serve in"), ["p6:serveInPlay"]);
assert.deepEqual(heard("Carine serve error"), ["p10:serveErrors"]);
assert.deepEqual(heard("Maddie dig"), ["p21:digs"]);
assert.deepEqual(heard("ace Natalia"), ["p77:aces"]);
assert.deepEqual(heard("Mikey kill Khloe dig"), ["p1:kills", "p3:digs"]);
assert.deepEqual(heard("noise"), []);
assert.deepEqual(heard("Chloe kill"), ["p3:kills"]);
assert.deepEqual(heard("Chlo\u00e9 dig"), ["p3:digs"]);
assert.deepEqual(heard("Cloe ace"), ["p3:aces"]);
assert.deepEqual(heard("Chloey block"), ["p3:blocks"]);
assert.deepEqual(heard("Kloe serve in"), ["p3:serveInPlay"]);
assert.deepEqual(heard("Karen dig"), ["p10:digs"]);
assert.deepEqual(heard("Karen serve error"), ["p10:serveErrors"]);
assert.deepEqual(heard("Karin kill"), ["p10:kills"]);
assert.deepEqual(heard("Caryn ace"), ["p10:aces"]);
assert.deepEqual(heard("Corine block"), ["p10:blocks"]);
assert.deepEqual(heard("Carine kill"), ["p10:kills"]);

const customKhloe = { id: "custom-khloe", number: "99", name: "Khloe", onCourt: true };
const customCarine = { id: "custom-carine", number: "98", name: "Carine", onCourt: true };
const customRoster = [customKhloe, customCarine];
assert.deepEqual(
  parseVoice("Chloe kill", customRoster).map((hit) => `${hit.player.id}:${hit.key}`),
  ["custom-khloe:kills"]
);
assert.deepEqual(
  parseVoice("Chlo\u00e9 dig", customRoster).map((hit) => `${hit.player.id}:${hit.key}`),
  ["custom-khloe:digs"]
);
assert.deepEqual(
  parseVoice("Karen ace", customRoster).map((hit) => `${hit.player.id}:${hit.key}`),
  ["custom-carine:aces"]
);
assert.deepEqual(
  parseVoice("Karen serve error", customRoster).map((hit) => `${hit.player.id}:${hit.key}`),
  ["custom-carine:serveErrors"]
);

const applied = applyCallsToStats(
  {
    set1: {},
    set2: {},
    set3: {},
    set4: {},
    set5: {},
  },
  [
    { playerId: "p1", stat: "assists" },
    { playerId: "p2", stat: "blocks" },
    { playerId: "p10", stat: "kills" },
    { playerId: "missing", stat: "kills" },
    { playerId: "p1", stat: "not-a-stat" },
  ],
  "set1",
  new Set(["p1", "p2", "p10"])
);
assert.equal(applied.applied.length, 3);
assert.equal(applied.stats.set1.p1.assists, 1);
assert.equal(applied.stats.set1.p2.blocks, 1);
assert.equal(applied.stats.set1.p10.kills, 1);
assert.equal(applied.stats.set1.p10.kills + applied.stats.set1.p10.errors + applied.stats.set1.p10.inPlay, 1);
assert.equal(applied.stats.set2.p1, undefined);
const again = applyCallsToStats(applied.stats, [{ playerId: "p1", stat: "assists" }], "set1", new Set(["p1"]));
assert.equal(again.stats.set1.p1.assists, 2);
assert.deepEqual(heard("Mikaela serve receive three"), ["p1:sr3"]);
assert.deepEqual(heard("Mikayla serve received three"), ["p1:sr3"]);
assert.deepEqual(heard("Number four kill"), ["p4:kills"]);
assert.deepEqual(heard("Bailey block plus one"), ["p4:blocks"]);
assert.deepEqual(heard("Khloe ace"), ["p3:aces"]);

const errorAliases = [
  "err",
  "er",
  "air",
  "air or",
  "air-or",
  "airer",
  "eror",
  "errer",
  "arrow",
  "era",
  "ehrer",
  "uh ror",
  "uh-ror",
  "error's",
  "error\u2019s",
  "errors",
  "terror",
];
for (const word of errorAliases) {
  assert.deepEqual(heard(`Bailey serve receive ${word}`), ["p4:sre"], word);
  assert.equal(voiceNeedNumber(`Bailey serve receive ${word}`), null, word);
  assert.deepEqual(heard(`21 block ${word}`), ["p21:blockErrors"], word);
  assert.equal(voiceNeedNumber(`21 block ${word}`), null, word);
  assert.deepEqual(heard(`Carine serve ${word}`), ["p10:serveErrors"], word);
  assert.deepEqual(heard(`Samya attack ${word}`), ["p2:errors"], word);
  assert.deepEqual(heard(`Khloe receive ${word}`), ["p3:sre"], word);
  assert.deepEqual(heard(`Khloe reception ${word}`), ["p3:sre"], word);
}
assert.deepEqual(heard("error serve Bailey"), ["p4:serveErrors"]);
assert.deepEqual(heard("air serve Bailey"), ["p4:serveErrors"]);
assert.deepEqual(heard("uh-ror serve Carine"), ["p10:serveErrors"]);
assert.deepEqual(heard("Madison blocks arrow"), ["p21:blockErrors"]);
assert.deepEqual(heard("Madison blk er"), ["p21:blockErrors"]);
assert.deepEqual(heard("Khloe received era"), ["p3:sre"]);
assert.deepEqual(heard("Bailey serve received air-or"), ["p4:sre"]);
assert.deepEqual(heard("Bailey serve receive 1"), ["p4:sr1"]);
assert.equal(voiceNeedNumber("Bailey serve receive 1"), null);
assert.deepEqual(heard("Bailey block"), ["p4:blocks"]);
assert.equal(voiceNeedNumber("Bailey block"), null);
assert.equal(voiceNeedNumber("Bailey block two"), "block");
assert.equal(voiceNeedNumber("Brenna pass"), "receive");
assert.deepEqual(heard("Brenna pass"), []);
assert.deepEqual(heard("Serrano kill"), ["p77:kills"]);
assert.deepEqual(heard("Rae dig"), ["p1:digs"]);
assert.deepEqual(heard("terror ace"), []);
assert.deepEqual(heard("Mikaela error"), []);
assert.deepEqual(heard("Bailey block plus one"), ["p4:blocks"]);

const blockAssistPhrases = [
  "Bailey block assist",
  "4 block assist",
  "block assist Bailey",
  "Bailey block assists",
  "4 block assists",
  "block assists Bailey",
  "Bailey blocked assist",
  "4 blocked assist",
  "blocked assist Bailey",
  "Bailey block a sis",
  "4 block a sis",
  "block a sis Bailey",
  "Bailey assist block",
  "Bailey half block",
  "Bailey block half",
  "Bailey block point five",
];
for (const phrase of blockAssistPhrases) {
  assert.deepEqual(heard(phrase), ["p4:blockAssists"], phrase);
}
assert.deepEqual(heard("Bailey assist"), ["p4:assists"]);
assert.deepEqual(heard("block"), []);
assert.deepEqual(heard("block assist"), []);
assert.deepEqual(heard("block assists"), []);
assert.deepEqual(heard("blocked assist"), []);
assert.deepEqual(heard("block a sis"), []);
assert.equal(voiceNeedNumber("block"), null);
assert.equal(voiceNeedNumber("block assist"), null);
assert.equal(voiceNeedNumber("block assists"), null);
assert.equal(voiceNeedNumber("blocked assist"), null);
assert.equal(voiceNeedNumber("block a sis"), null);
assert.equal(voiceNeedNumber("Bailey block assist"), null);

const reserved = new Set<string>([
  "serve",
  "receive",
  "received",
  "reception",
  "pass",
  "sr",
  "block",
  "blocks",
  "blk",
  "plus",
  "minus",
  "negative",
  "kill",
  "kills",
  "attack",
  "dig",
  "digs",
  "assist",
  "assists",
  "ace",
  "aces",
  "in",
  "play",
  "inplay",
  "number",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "eight",
  "ten",
  "zero",
  "won",
  "to",
  "too",
  "for",
  "s",
  "r",
  "e",
]);
for (const player of DEFAULT_PLAYERS) {
  player.name
    .toLowerCase()
    .replace(/['\u2019`]/g, "")
    .split(/[^a-z0-9]+/)
    .forEach((token) => reserved.add(token));
}
for (const nicknames of Object.values(VOICE_NICKNAMES)) {
  nicknames.forEach((token) => reserved.add(token));
}
for (const phrase of ERROR_ALIAS_PHRASES) {
  for (const token of phrase) assert.equal(reserved.has(token), false, token);
}
const statWords = new Set<string>([
  "serve",
  "receive",
  "received",
  "reception",
  "pass",
  "sr",
  "block",
  "blocks",
  "blk",
  "plus",
  "minus",
  "negative",
  "kill",
  "kills",
  "attack",
  "dig",
  "digs",
  "assist",
  "assists",
  "ace",
  "aces",
  "in",
  "play",
  "inplay",
  "number",
  "error",
  "errors",
]);
const aliasOwners = new Map<string, string>();
for (const player of DEFAULT_PLAYERS) {
  const tokens = [
    ...player.name
      .toLowerCase()
      .replace(/['\u2019`]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length >= 2),
    ...(VOICE_NICKNAMES[player.id] ?? []),
  ];
  for (const token of tokens) {
    const owner = aliasOwners.get(token);
    assert.equal(owner === undefined || owner === player.id, true, token);
    aliasOwners.set(token, player.id);
    assert.equal(statWords.has(token), false, token);
  }
}
assert.deepEqual(
  heard("Mikaela serve receive three. Number four kill. Bailey block plus one. Khloe ace."),
  ["p1:sr3", "p4:kills", "p4:blocks", "p3:aces"]
);

assert.equal(countSwears("Bailey kill damn"), 1);
assert.deepEqual(heard("Bailey kill damn"), ["p4:kills"]);
const sheet = {
  set1: { p1: sanitizeLine({ kills: 2 }) },
  set2: { p4: sanitizeLine({ assists: 1 }) },
  set3: {},
  set4: {},
  set5: {},
};
const sheetHistory = [
  { setId: "set1" as const, playerId: "p1", stat: "kills" as const, playerLabel: "Mikaela", swears: 2 },
  { setId: "set2" as const, playerId: "p4", stat: "assists" as const, playerLabel: "Bailey" },
];
for (const view of ["set1", "set2", "set3", "set4", "set5", "match"] as const) {
  assert.equal(resetSheet(sheet, sheetHistory, view).swearCount, 0, view);
}
const setReset = resetSheet(sheet, sheetHistory, "set1");
assert.equal(setReset.stats.set1.p1, undefined);
assert.equal(setReset.stats.set2.p4.assists, 1);
assert.deepEqual(setReset.history.map((entry) => entry.setId), ["set2"]);
const matchReset = resetSheet(sheet, sheetHistory, "match");
assert.equal(matchReset.stats.set1.p1, undefined);
assert.equal(matchReset.stats.set2.p4, undefined);
assert.deepEqual(matchReset.history, []);

const emptyScores = createEmptyScores();
assert.deepEqual(sanitizeScores(null), emptyScores);
assert.deepEqual(sanitizeScores(undefined), emptyScores);
assert.deepEqual(sanitizeScores("nope"), emptyScores);
assert.deepEqual(
  sanitizeScores({
    set1: { home: 25, away: 20 },
    set2: { home: -3, away: 18.9 },
    set3: { home: "12", away: Number.NaN },
    extra: { home: 9, away: 9 },
  }),
  {
    set1: { home: 25, away: 20 },
    set2: { home: 0, away: 18 },
    set3: { home: 0, away: 0 },
    set4: { home: 0, away: 0 },
    set5: { home: 0, away: 0 },
  }
);
assert.equal(hasRecordedScore(emptyScores), false);
assert.equal(hasRecordedScore(sanitizeScores({ set4: { home: 0, away: 1 } })), true);

let liveScores = createEmptyScores();
liveScores = bumpSetScore(liveScores, "set1", "home", 1);
liveScores = bumpSetScore(liveScores, "set1", "home", 1);
liveScores = bumpSetScore(liveScores, "set1", "away", 1);
liveScores = bumpSetScore(liveScores, "set2", "away", 1);
assert.deepEqual(liveScores.set1, { home: 2, away: 1 });
assert.deepEqual(liveScores.set2, { home: 0, away: 1 });
assert.deepEqual(liveScores.set3, { home: 0, away: 0 });
liveScores = bumpSetScore(liveScores, "set1", "away", -1);
assert.deepEqual(liveScores.set1, { home: 2, away: 0 });
liveScores = bumpSetScore(liveScores, "set1", "away", -1);
assert.deepEqual(liveScores.set1, { home: 2, away: 0 });
assert.deepEqual(setsWon(sanitizeScores({
  set1: { home: 25, away: 20 },
  set2: { home: 23, away: 25 },
  set3: { home: 15, away: 15 },
  set4: { home: 0, away: 0 },
  set5: { home: 8, away: 6 },
})), { home: 2, away: 1 });
assert.equal(
  formatMatchScoreLine(sanitizeScores({
    set1: { home: 25, away: 20 },
    set2: { home: 23, away: 25 },
  })),
  "Sets 1\u20131 \u00b7 Set 1 25\u201320 \u00b7 Set 2 23\u201325"
);

assert.equal(setWinProbability(0, 0, 25), 50);
assert.equal(setWinProbability(25, 20, 25), 100);
assert.equal(setWinProbability(20, 25, 25), 0);
assert.equal(setWinProbability(24, 24, 25), 50);
assert.equal(setWinProbability(25, 24, 25), 75);
assert.equal(setWinProbability(24, 25, 25), 25);
assert.equal(setWinProbability(15, 13, 15), 100);
assert.equal(setWinProbability(18, 12, 25) > 50, true);
assert.equal(setWinProbability(12, 18, 25) < 50, true);
assert.equal(setWinProbability(18, 12, 25) + setWinProbability(12, 18, 25), 100);
assert.equal(setWinProbability(7, 3, 25) + setWinProbability(3, 7, 25), 100);
assert.equal(setWinProbability(24, 22, 25) + setWinProbability(22, 24, 25), 100);
assert.equal(setWinProbability(10, 10, 25), 50);
assert.equal(setWinProbability(0, 0, 15), 50);
assert.equal(setWinProbability(14, 14, 15), 50);
assert.equal(setWinProbability(15, 14, 15), 75);

const evenHomePct = setWinProbability(0, 0, 25);
const evenAwayPct = 100 - evenHomePct;
assert.equal(evenHomePct, 50);
assert.equal(evenAwayPct, 50);
assert.equal(evenHomePct + evenAwayPct, 100);
assert.equal(opponentWinProbability(evenHomePct), evenAwayPct);

const leadingHomePct = setWinProbability(18, 12, 25);
const leadingAwayPct = 100 - leadingHomePct;
assert.equal(leadingHomePct > 50, true);
assert.equal(leadingAwayPct < 50, true);
assert.equal(leadingHomePct + leadingAwayPct, 100);
assert.equal(opponentWinProbability(leadingHomePct), leadingAwayPct);
assert.equal(leadingAwayPct, setWinProbability(12, 18, 25));

const trailingHomePct = setWinProbability(12, 18, 25);
const trailingAwayPct = 100 - trailingHomePct;
assert.equal(trailingHomePct < 50, true);
assert.equal(trailingAwayPct > 50, true);
assert.equal(trailingHomePct + trailingAwayPct, 100);

assert.equal(
  dualWinProbabilityLabel("Home Club", "Opponent", leadingHomePct, leadingAwayPct),
  `Home Club ${leadingHomePct}% vs Opponent ${leadingAwayPct}% chance of winning`
);

assert.equal(matchWinProbability(createEmptyScores()), 50);
assert.equal(
  matchWinProbability(sanitizeScores({
    set1: { home: 25, away: 20 },
    set2: { home: 25, away: 18 },
  })),
  88
);
assert.equal(
  matchWinProbability(sanitizeScores({
    set1: { home: 25, away: 20 },
    set2: { home: 25, away: 18 },
    set3: { home: 25, away: 16 },
  })),
  100
);
assert.equal(
  matchWinProbability(sanitizeScores({
    set1: { home: 20, away: 25 },
    set2: { home: 18, away: 25 },
    set3: { home: 16, away: 25 },
  })),
  0
);

const matchLeadHomePct = matchWinProbability(sanitizeScores({
  set1: { home: 25, away: 20 },
  set2: { home: 25, away: 18 },
}));
const matchLeadAwayPct = 100 - matchLeadHomePct;
assert.equal(matchLeadHomePct, 88);
assert.equal(matchLeadAwayPct, 12);
assert.equal(matchLeadHomePct + matchLeadAwayPct, 100);
assert.equal(opponentWinProbability(matchLeadHomePct), 12);
assert.equal(
  dualWinProbabilityLabel("Home Club", "Opponent", matchLeadHomePct, matchLeadAwayPct),
  "Home Club 88% vs Opponent 12% chance of winning"
);

const scoredSheet = sanitizeScores({
  set1: { home: 12, away: 9 },
  set2: { home: 4, away: 7 },
  set3: { home: 1, away: 0 },
  set4: { home: 0, away: 0 },
  set5: { home: 0, away: 0 },
});
const setScoreReset = resetSheet(sheet, sheetHistory, "set1", scoredSheet);
assert.deepEqual(setScoreReset.scores.set1, { home: 0, away: 0 });
assert.deepEqual(setScoreReset.scores.set2, { home: 4, away: 7 });
assert.deepEqual(setScoreReset.scores.set3, { home: 1, away: 0 });
assert.equal(setScoreReset.stats.set2.p4.assists, 1);
const matchScoreReset = resetSheet(sheet, sheetHistory, "match", scoredSheet);
assert.deepEqual(matchScoreReset.scores, emptyScores);
assert.equal(matchScoreReset.stats.set1.p1, undefined);

assert.equal(countSwears("f*** that"), 1);
assert.equal(countSwears("s***"), 1);
assert.equal(countSwears("f**k"), 1);
assert.equal(countSwears("what the hell"), 1);
assert.equal(countSwears("damn that shit"), 2);
assert.equal(countSwears("damned"), 1);
assert.equal(countSwears("fucking"), 1);
assert.equal(countSwears("Bailey assist class"), 0);
assert.deepEqual(heard("Bailey assist class"), ["p4:assists"]);
assert.equal(countSwears("Dickens Hancock class assist hello"), 0);
assert.equal(countSwears("assisting"), 0);
assert.equal(countSwears("assessment"), 0);
assert.deepEqual(heard("what the hell"), []);
assert.deepEqual(heard("f*** that"), []);

const connectionHistory = [
  { setId: "set1" as const, playerId: "p4", stat: "assists" as const, playerLabel: "#4 Bailey Lewis" },
  { setId: "set1" as const, playerId: "p3", stat: "kills" as const, playerLabel: "#3 Khloe Holeman" },
  { setId: "set1" as const, playerId: "p4", stat: "assists" as const, playerLabel: "#4 Bailey Lewis" },
  { setId: "set1" as const, playerId: "p4", stat: "kills" as const, playerLabel: "#4 Bailey Lewis" },
  { setId: "set1" as const, playerId: "p1", stat: "assists" as const, playerLabel: "#1 Rae Garcia" },
  { setId: "set2" as const, playerId: "p3", stat: "kills" as const, playerLabel: "#3 Khloe Holeman" },
  { setId: "set2" as const, playerId: "p4", stat: "assists" as const, playerLabel: "#4 Bailey Lewis" },
  { setId: "set2" as const, playerId: "p5", stat: "digs" as const, playerLabel: "#5 Brenna McBryde" },
  { setId: "set2" as const, playerId: "p3", stat: "kills" as const, playerLabel: "#3 Khloe Holeman" },
  { setId: "set2" as const, playerId: "p1", stat: "assists" as const, playerLabel: "#1 Rae Garcia" },
  { setId: "set2" as const, playerId: "p3", stat: "kills" as const, playerLabel: "#3 Khloe Holeman" },
];
assert.deepEqual(volleyballConnections(connectionHistory, "set1"), [
  { fromId: "p4", toId: "p3", count: 1, twoMade: 0, threeMade: 0 },
]);
assert.deepEqual(volleyballConnections(connectionHistory, "set2"), [
  { fromId: "p1", toId: "p3", count: 1, twoMade: 0, threeMade: 0 },
]);
assert.deepEqual(
  volleyballConnections(connectionHistory, "match").map((item) => `${item.fromId}>${item.toId}:${item.count}`),
  ["p1>p3:1", "p4>p3:1"]
);
assert.equal(volleyballConnections(connectionHistory.slice(0, 1), "match").length, 0);
assert.equal(volleyballConnections(connectionHistory.slice(0, 2), "set1")[0]?.count, 1);
const undoneKill = volleyballConnections(connectionHistory.slice(0, 1), "set1");
assert.equal(undoneKill.length, 0);
const resetSet1 = resetSheet(
  { set1: { p4: sanitizeLine({ assists: 1 }), p3: sanitizeLine({ kills: 1 }) }, set2: {}, set3: {}, set4: {}, set5: {} },
  connectionHistory,
  "set1"
);
assert.equal(volleyballConnections(resetSet1.history, "set1").length, 0);
assert.equal(volleyballConnections(resetSet1.history, "match")[0]?.fromId, "p1");
assert.deepEqual(volleyballConnections(resetSheet({ set1: {}, set2: {}, set3: {}, set4: {}, set5: {} }, connectionHistory, "match").history, "match"), []);

const volleyballPdfName = pdfFilename("volleyball", "North High!");
assert.equal(volleyballPdfName.endsWith(".pdf"), true);
assert.match(volleyballPdfName, /^impact-stats-volleyball-north-high-\d{4}-\d{2}-\d{2}\.pdf$/);
assert.equal(safePdfFilename("stats"), "stats.pdf");
assert.equal(safePdfFilename("Match Sheet.PDF"), "Match-Sheet.pdf");
assert.equal(safePdfFilename("../weird name?.pdf"), "weird-name.pdf");
assert.equal(safePdfFilename(""), "impact-stats.pdf");
assert.equal(shouldShareStatPdf(), false);
assert.equal(shouldShareStatPdf(true), false);
const logicPdf = buildStatPdf({
  filename: volleyballPdfName,
  sportLabel: "Volleyball",
  clubName: "Home Club",
  opponent: "North High",
  score: "Sets 1-0",
  primaryColor: "#E36A12",
  secondaryColor: "#10243F",
  tables: [{ title: "Match total", columns: ["Player", "K"], rows: [["Mikaela", "1"], ["Team Total", "1"]] }],
});
const logicPdfBytes = Buffer.from(logicPdf.output("arraybuffer"));
assert.equal(logicPdfBytes.subarray(0, 5).toString("latin1"), "%PDF-");
assert.equal(logicPdfBytes.length > 0, true);

assert.deepEqual(heard("Bailey to Khloe kill"), ["p4:assists", "p3:kills"]);
assert.deepEqual(heard("4 to 3 kill"), ["p4:assists", "p3:kills"]);
assert.deepEqual(heard("Bailey to Khloe kills"), ["p4:assists", "p3:kills"]);
assert.equal(
  voiceHeardLine(parseVoice("Bailey to Khloe kill", DEFAULT_PLAYERS)),
  "Heard: #4 Bailey – Assist · #3 Khloe – Kill"
);
assert.deepEqual(heard("4 pass to"), ["p4:sr2"]);
assert.deepEqual(heard("4 pass too"), ["p4:sr2"]);
assert.deepEqual(heard("4 receive to"), ["p4:sr2"]);
assert.deepEqual(heard("Bailey receive too"), ["p4:sr2"]);
assert.deepEqual(heard("Khloe kill"), ["p3:kills"]);
assert.deepEqual(heard("Bailey assist"), ["p4:assists"]);

const startRotation = sanitizeRotation(null, DEFAULT_PLAYERS);
assert.deepEqual(startRotation.order, ["p1", "p2", "p3", "p4", "p5", "p6"]);
assert.equal(servingPlayerId(startRotation), "p1");
assert.equal(positionOf(startRotation, "p1"), 1);
assert.equal(positionOf(startRotation, "p2"), 2);
assert.equal(positionOf(startRotation, "p6"), 6);

const rotated = rotateOnce(startRotation, DEFAULT_PLAYERS);
assert.deepEqual(rotated.rotation.order, ["p2", "p3", "p4", "p5", "p6", "p1"]);
assert.equal(positionOf(rotated.rotation, "p2"), 1);
assert.equal(positionOf(rotated.rotation, "p1"), 6);

const resetPositions = cyclePlayerPosition(startRotation, "p1");
assert.equal(positionOf(resetPositions, "p1"), 2);
assert.equal(positionOf(resetPositions, "p2"), 1);

let liberoState = designateLibero(startRotation, "p8");
assert.equal(liberoState.liberoId, "p8");
const liberoIn = bringLiberoIn(liberoState, DEFAULT_PLAYERS, "p5");
assert.equal(liberoIn.rotation.order.includes("p8"), false);
assert.deepEqual(liberoIn.rotation.order, ["p1", "p2", "p3", "p4", "p5", "p6"]);
assert.equal(liberoIn.rotation.liberoReplacedId, "p5");
assert.equal(liberoIn.rotation.liberoActive, true);
assert.equal(liberoIn.players.find((player) => player.id === "p8")?.onCourt, false);
assert.equal(liberoIn.players.find((player) => player.id === "p5")?.onCourt, true);
assert.equal(positionOf(liberoIn.rotation, "p5"), 5);

const afterLiberoRotate = rotateOnce(liberoIn.rotation, liberoIn.players);
assert.equal(afterLiberoRotate.rotation.order.includes("p8"), false);
assert.equal(afterLiberoRotate.players.find((player) => player.id === "p5")?.onCourt, true);
assert.equal(positionOf(afterLiberoRotate.rotation, "p5"), 4);
assert.equal(afterLiberoRotate.rotation.liberoReplacedId, "p5");
assert.equal(afterLiberoRotate.rotation.liberoActive, false);

let backRowAgain = afterLiberoRotate;
for (let i = 0; i < 4; i += 1) {
  backRowAgain = rotateOnce(backRowAgain.rotation, backRowAgain.players);
}
assert.equal(backRowAgain.rotation.order.includes("p5"), true);
assert.equal(backRowAgain.rotation.order.includes("p8"), false);
assert.equal(backRowAgain.rotation.liberoActive, true);
assert.equal(positionOf(backRowAgain.rotation, "p5") === 5 || positionOf(backRowAgain.rotation, "p5") === 6, true);

const liberoOut = takeLiberoOut(liberoIn.rotation, liberoIn.players);
assert.equal(liberoOut.rotation.liberoActive, false);
assert.equal(liberoOut.players.find((player) => player.id === "p5")?.onCourt, true);
assert.deepEqual(liberoOut.rotation.order, ["p1", "p2", "p3", "p4", "p5", "p6"]);

const migratedLibero = sanitizeRotation(
  { order: ["p1", "p2", "p3", "p4", "p8", "p6"], liberoId: "p8", liberoReplacedId: "p5" },
  DEFAULT_PLAYERS.map((player) =>
    player.id === "p8" ? { ...player, onCourt: true } : player.id === "p5" ? { ...player, onCourt: false } : player
  )
);
assert.deepEqual(migratedLibero.order, ["p1", "p2", "p3", "p4", "p5", "p6"]);
assert.equal(migratedLibero.liberoActive, true);

const swapped = replaceInRotation(startRotation, DEFAULT_PLAYERS, "p1", "p8");
assert.equal(swapped.rotation.order[0], "p8");
assert.equal(swapped.players.find((player) => player.id === "p1")?.onCourt, false);

const restored = sanitizeRotation(
  { order: ["p2", "p3", "p4", "p5", "p6", "p1"], liberoId: "p8", liberoReplacedId: "p5" },
  DEFAULT_PLAYERS
);
assert.deepEqual(restored.order, ["p2", "p3", "p4", "p5", "p6", "p1"]);
assert.equal(restored.liberoId, "p8");

const startWithLibero = bringLiberoIn(designateLibero(startRotation, "p8"), DEFAULT_PLAYERS, "p5");
const rotatedStart = rotateOnce(startWithLibero.rotation, startWithLibero.players);
const restoredStart = restoreStartingLineup(startWithLibero.rotation, rotatedStart.players);
assert.deepEqual(restoredStart.rotation.order, ["p1", "p2", "p3", "p4", "p5", "p6"]);
assert.equal(restoredStart.rotation.liberoActive, true);
assert.equal(restoredStart.rotation.liberoId, "p8");
assert.equal(restoredStart.players.find((player) => player.id === "p5")?.onCourt, true);
assert.equal(restoredStart.players.find((player) => player.id === "p1")?.name, "Rae Garcia");
const savedStarts = sanitizeStartingRotations(undefined, DEFAULT_PLAYERS, startRotation);
assert.deepEqual(savedStarts.set1.order, startRotation.order);
assert.deepEqual(savedStarts.set2.order, startRotation.order);

console.log("logic checks passed");
