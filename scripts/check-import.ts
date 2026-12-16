import assert from "node:assert/strict";
import { DEFAULT_PLAYERS } from "../src/App";
import { parseStatImport, setIdFromLabel } from "../src/importStats";

const roster = DEFAULT_PLAYERS.map((player) => ({
  id: player.id,
  number: player.number,
  name: player.name,
}));

const commentary = `# commentary
#,Player,K,E,TA,Hit %,Ast,Dig,BLK,BE,BLK +/-,SR3,SR2,SR1,SRE,Rec Att,Pass Rtg,Serve In,Ace,SE,Serve %
1,Mikaela Rae Garcia,4,1,8,.375,2,3,2,1,+1,2,1,0,1,4,1.75,3,1,0,100%
99,Unknown Guest,1,0,1,1.000,0,0,0,0,0,0,0,0,0,0,-,0,0,0,-
4,Bailey Lewis,1,0,2,.500,0,1,1,0,+1,0,0,1,0,1,1.00,0,0,1,0%
Team Total,,5,1,10,.400,2,4,3,1,+2,2,1,1,1,5,1.60,3,1,1,80%
`;

const commentaryPlan = parseStatImport(commentary, roster, "set1");
assert.deepEqual(commentaryPlan.sets, ["set1"]);
assert.equal(commentaryPlan.matched.length, 2);
const mikaela = commentaryPlan.bySet.set1?.p1;
assert.ok(mikaela);
assert.equal(mikaela.kills, 4);
assert.equal(mikaela.errors, 1);
assert.equal(mikaela.inPlay, 3);
assert.equal(mikaela.assists, 2);
assert.equal(mikaela.digs, 3);
assert.equal(mikaela.blocks, 2);
assert.equal(mikaela.blockAssists, 0);
assert.equal(mikaela.blockErrors, 1);
assert.equal(mikaela.sr3, 2);
assert.equal(mikaela.sr2, 1);
assert.equal(mikaela.sr1, 0);
assert.equal(mikaela.sre, 1);
assert.equal(mikaela.serveInPlay, 3);
assert.equal(mikaela.aces, 1);
assert.equal(mikaela.serveErrors, 0);
assert.equal(commentaryPlan.bySet.set1?.p4?.kills, 1);
assert.equal(commentaryPlan.bySet.set1?.p4?.inPlay, 1);
assert.equal(commentaryPlan.totals.kills, 5);
assert.ok(commentaryPlan.issues.some((issue) => issue.message.includes("Unknown Guest")));
assert.equal(commentaryPlan.bySet.set1?.p99, undefined);

const exported = `# AV Impact vs. Opponent
Player,#,Status,Kills,Attack Errors,In-Play,Total Attempts,Hit %,Assists,Digs,BLK,BE,BLK +/-,SR3,SR2,SR1,SRE,Rec Att,Pass Rtg,Serve In-Play,Aces,Serve Errors,Serve %
"Mikaela Rae Garcia",1,On Court,4,1,9,99,.000,2,3,2,1,+1,2,1,0,1,4,2.00,3,1,0,100%
TEAM TOTAL,,,9,1,8,18,.000,2,3,2,1,+1,2,1,0,1,4,2.00,3,1,0,100%
`;
const roundTrip = parseStatImport(exported, roster, "set2");
assert.deepEqual(roundTrip.sets, ["set2"]);
assert.equal(roundTrip.bySet.set2?.p1?.inPlay, 9);
assert.equal(roundTrip.bySet.set2?.p1?.kills, 4);
assert.equal(roundTrip.totals.kills, 4);
assert.equal(roundTrip.issues.length, 0);

const sections = `Set 1
#,Player,K,E,TA,Hit %,Ast,Dig,BLK,BE,BLK +/-,SR3,SR2,SR1,SRE,Rec Att,Pass Rtg,Serve In,Ace,SE,Serve %
1,Mikaela Rae Garcia,1,0,1,1.000,0,0,0,0,0,0,0,0,0,0,-,0,0,0,-
S-2
#,Player,K,E,TA,Hit %,Ast,Dig,BLK,BE,BLK +/-,SR3,SR2,SR1,SRE,Rec Att,Pass Rtg,Serve In,Ace,SE,Serve %
8,Leila Parkhurst,0,0,0,-,0,2,1,0,+1,0,0,0,0,0,-,0,1,0,100%
`;
const split = parseStatImport(sections, roster, "set5");
assert.deepEqual(split.sets, ["set1", "set2"]);
assert.equal(split.bySet.set1?.p1?.kills, 1);
assert.equal(split.bySet.set2?.p8?.digs, 2);
assert.equal(split.bySet.set2?.p8?.blocks, 1);
assert.equal(split.bySet.set2?.p8?.aces, 1);
assert.equal(split.bySet.set5, undefined);

const jsonSheet = JSON.stringify([
  {
    "#": "3",
    Player: "Wrong Name",
    K: 2,
    E: 0,
    TA: 2,
    Dig: 1,
  },
]);
const fromJson = parseStatImport(jsonSheet, roster, "set3");
assert.equal(fromJson.bySet.set3?.p3?.kills, 2);
assert.equal(fromJson.bySet.set3?.p3?.inPlay, 0);
assert.equal(fromJson.bySet.set3?.p3?.digs, 1);

const withBa = `#,Player,K,E,TA,Hit %,Ast,Dig,BLK,BA,BE,BLK Tot,BLK +/-
4,Bailey Lewis,0,0,0,-,1,0,2,3,1,3.5,+2.5
`;
const baPlan = parseStatImport(withBa, roster, "set1");
assert.equal(baPlan.bySet.set1?.p4?.blocks, 2);
assert.equal(baPlan.bySet.set1?.p4?.blockAssists, 3);
assert.equal(baPlan.bySet.set1?.p4?.blockErrors, 1);
assert.equal(baPlan.bySet.set1?.p4?.assists, 1);
assert.equal(baPlan.totals.blockAssists, 3);

const withTally = `# #@$!& 4
#,Player,K,Ast
1,Mikaela Rae Garcia,2,1
`;
const tallyPlan = parseStatImport(withTally, roster, "set1");
assert.equal(tallyPlan.bySet.set1?.p1?.kills, 2);
assert.equal(tallyPlan.bySet.set1?.p1?.assists, 1);
assert.equal(tallyPlan.issues.length, 0);

assert.equal(setIdFromLabel("Set 4"), "set4");
assert.equal(setIdFromLabel("S-5"), "set5");
assert.equal(setIdFromLabel("Set 9"), null);

console.log("import checks passed");
