import assert from "node:assert/strict";
import {
  DEFAULT_CLUB,
  isAutoMatchLabel,
  matchLabelFor,
  monogram,
  sanitizeClub,
  subOutChoice,
} from "../src/clubProfile";
import { describeImport, readMatchFile } from "../src/matchArchive";
import { DEFAULT_PLAYERS } from "../src/App";

assert.equal(DEFAULT_CLUB.clubName, "Home Club");
assert.equal(DEFAULT_CLUB.primaryColor, "#E36A12");
assert.equal(DEFAULT_CLUB.secondaryColor, "#10243F");
assert.equal(DEFAULT_CLUB.logoDataUrl, null);
assert.equal(matchLabelFor("Home Club"), "Home Club vs. Opponent");
assert.equal(matchLabelFor("  "), "Home Club vs. Opponent");
assert.equal(monogram("Home Club"), "HC");
assert.equal(monogram("Ridge"), "RI");
assert.equal(isAutoMatchLabel("AV Impact vs. Opponent"), true);
assert.equal(isAutoMatchLabel("Finals vs. West"), false);

const cleaned = sanitizeClub({
  clubName: "Ridge",
  primaryColor: "orange",
  secondaryColor: "#112233",
  logoDataUrl: "https://example.com/logo.png",
  updatedAt: "t",
});
assert.equal(cleaned.clubName, "Ridge");
assert.equal(cleaned.primaryColor, "#E36A12");
assert.equal(cleaned.secondaryColor, "#112233");
assert.equal(cleaned.logoDataUrl, null);
assert.equal(subOutChoice(0), "direct");
assert.equal(subOutChoice(3), "modal");

const roster = DEFAULT_PLAYERS.map((player) => ({
  id: player.id,
  number: player.number,
  name: player.name,
}));

const archive = JSON.stringify({
  matches: [
    { matchLabel: "Home Club vs. North", stats: { set1: { p1: { kills: 3 }, p99: { kills: 1 } } } },
    { label: "Home Club vs. South", stats: { set1: { "4": { digs: 2 } } } },
  ],
});
const read = readMatchFile(archive, roster, "set1");
assert.equal(read.error, undefined);
assert.equal(read.plans.length, 2);
assert.equal(describeImport(read.plans).matches, 2);
assert.equal(describeImport(read.plans).players, 2);
assert.equal(read.plans[0].bySet.set1?.p1?.kills, 3);
assert.equal(read.plans[1].bySet.set1?.p4?.digs, 2);

const bad = readMatchFile("{", roster, "set1");
assert.match(bad.error || "", /JSON/);

const csv = readMatchFile("#,Player,K\n1,Mikaela Rae Garcia,4\n", roster, "set1");
assert.equal(csv.plans.length, 1);
assert.equal(csv.plans[0].bySet.set1?.p1?.kills, 4);

console.log("club checks passed");
