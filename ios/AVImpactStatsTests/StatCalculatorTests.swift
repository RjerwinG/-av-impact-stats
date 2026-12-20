import XCTest
@testable import AVImpactStats

final class StatCalculatorTests: XCTestCase {
    func testDefaultRosterMatchesWebApp() {
        XCTAssertEqual(RosterDefaults.players.count, 11)
        XCTAssertEqual(RosterDefaults.players.map(\.id), ["p1", "p2", "p3", "p4", "p5", "p6", "p8", "p10", "p21", "p22", "p77"])
        XCTAssertEqual(RosterDefaults.players.map(\.number), ["1", "2", "3", "4", "5", "6", "8", "10", "21", "22", "77"])
        XCTAssertEqual(RosterDefaults.players.map(\.onCourt), [true, true, true, true, true, true, false, false, false, false, false])
        XCTAssertEqual(RosterDefaults.players[0].name, "Mikaela Rae Garcia")
        XCTAssertEqual(RosterDefaults.maxOnCourt, 6)
    }

    func testHitPercentageFormatting() {
        XCTAssertEqual(StatCalculator.formatHitPct(kills: 0, errors: 0, attempts: 0), ".000")
        XCTAssertEqual(StatCalculator.formatHitPct(kills: 1, errors: 0, attempts: 1), "1.000")
        XCTAssertEqual(StatCalculator.formatHitPct(kills: 5, errors: 2, attempts: 10), ".300")
        XCTAssertEqual(StatCalculator.formatHitPct(kills: 1, errors: 4, attempts: 10), "-.300")
        XCTAssertEqual(StatCalculator.formatHitPct(kills: 3, errors: 1, attempts: 4), ".500")
    }

    func testPassRatingAndReceiveAttempts() {
        XCTAssertEqual(StatCalculator.formatPassRating(.empty), "-")
        var line = StatLine()
        line.sr3 = 1
        line.sr2 = 1
        line.sr1 = 1
        line.sre = 1
        XCTAssertEqual(StatCalculator.receiveAttempts(line), 4)
        XCTAssertEqual(StatCalculator.receivePoints(line), 6)
        XCTAssertEqual(StatCalculator.formatPassRating(line), "1.50")

        var perfect = StatLine()
        perfect.sr3 = 1
        XCTAssertEqual(StatCalculator.formatPassRating(perfect), "3.00")

        var mixed = StatLine()
        mixed.sr3 = 2
        mixed.sr1 = 1
        XCTAssertEqual(StatCalculator.formatPassRating(mixed), "2.33")

        var unrated = StatLine()
        unrated.sr = 4
        XCTAssertEqual(StatCalculator.formatPassRating(unrated), "-")
        XCTAssertEqual(StatCalculator.receiveAttempts(unrated), 0)
    }

    func testBlockTotalsAndDelta() {
        var stuff = StatLine()
        stuff.blocks = 1
        stuff.blockAssists = 1
        XCTAssertEqual(StatCalculator.formatBlockTotal(stuff), "1.5")
        XCTAssertEqual(StatCalculator.formatBlockDelta(stuff), "+1.5")

        var withError = StatLine()
        withError.blocks = 1
        withError.blockAssists = 1
        withError.blockErrors = 1
        XCTAssertEqual(StatCalculator.formatBlockDelta(withError), "+0.5")

        var negative = StatLine()
        negative.blockAssists = 1
        negative.blockErrors = 1
        XCTAssertEqual(StatCalculator.formatBlockDelta(negative), "−0.5")

        XCTAssertEqual(StatCalculator.formatBlockDelta(.empty), "0")
        XCTAssertEqual(StatCalculator.formatBlockTotal(StatLine(blocks: 2, blockAssists: 2)), "3")
    }

    func testServePercentage() {
        XCTAssertEqual(StatCalculator.formatServePct(aces: 0, serveInPlay: 0, serveErrors: 0), "—")
        XCTAssertEqual(StatCalculator.formatServePct(aces: 1, serveInPlay: 1, serveErrors: 0), "100%")
        XCTAssertEqual(StatCalculator.formatServePct(aces: 1, serveInPlay: 1, serveErrors: 2), "50%")
    }

    func testHitPctToneThresholds() {
        XCTAssertNil(StatCalculator.hitPctTone(kills: 1, errors: 0, attempts: 2))
        XCTAssertEqual(StatCalculator.hitPctTone(kills: 3, errors: 0, attempts: 3), .success)
        XCTAssertEqual(StatCalculator.hitPctTone(kills: 0, errors: 3, attempts: 3), .danger)
        XCTAssertNil(StatCalculator.hitPctTone(kills: 1, errors: 1, attempts: 4))
    }

    func testRecordUndoAndImpactTotals() {
        var snapshot = MatchSnapshot.empty()
        let khloe = RosterDefaults.players[2]
        let bailey = RosterDefaults.players[3]
        snapshot = StatCalculator.record(snapshot, player: bailey, stat: .assists, setID: .set1)
        snapshot = StatCalculator.record(snapshot, player: khloe, stat: .kills, setID: .set1)
        snapshot = StatCalculator.record(snapshot, player: khloe, stat: .kills, setID: .set1)
        snapshot = StatCalculator.record(snapshot, player: khloe, stat: .errors, setID: .set1)

        let line = StatCalculator.line(in: snapshot, playerId: "p3", view: .set1)
        XCTAssertEqual(line.kills, 2)
        XCTAssertEqual(line.errors, 1)
        XCTAssertEqual(StatCalculator.totalAttempts(line), 3)
        XCTAssertEqual(StatCalculator.formatHitPct(kills: line.kills, errors: line.errors, attempts: 3), ".333")

        let totals = StatCalculator.totals(in: snapshot, view: .set1)
        XCTAssertEqual(totals.kills, 2)
        XCTAssertEqual(totals.assists, 1)

        snapshot = StatCalculator.undo(snapshot)
        XCTAssertEqual(StatCalculator.line(in: snapshot, playerId: "p3", view: .set1).errors, 0)
        XCTAssertEqual(snapshot.history.count, 3)
    }

    func testMatchViewSumsSetsAndResetClearsOnlyActiveSet() {
        var snapshot = MatchSnapshot.empty()
        let player = RosterDefaults.players[0]
        snapshot = StatCalculator.record(snapshot, player: player, stat: .kills, setID: .set1)
        snapshot = StatCalculator.record(snapshot, player: player, stat: .digs, setID: .set2)
        snapshot.scores["set1"] = SetScore(home: 25, away: 20)
        snapshot.scores["set2"] = SetScore(home: 18, away: 25)

        XCTAssertEqual(StatCalculator.line(in: snapshot, playerId: "p1", view: .match).kills, 1)
        XCTAssertEqual(StatCalculator.line(in: snapshot, playerId: "p1", view: .match).digs, 1)
        XCTAssertEqual(StatCalculator.setsWon(snapshot).home, 1)
        XCTAssertEqual(StatCalculator.setsWon(snapshot).away, 1)

        let resetSet = StatCalculator.reset(snapshot, view: .set1)
        XCTAssertEqual(StatCalculator.line(in: resetSet, playerId: "p1", view: .set1).kills, 0)
        XCTAssertEqual(StatCalculator.line(in: resetSet, playerId: "p1", view: .set2).digs, 1)
        XCTAssertEqual(resetSet.scores["set1"]?.home, 0)
        XCTAssertEqual(resetSet.scores["set2"]?.away, 25)

        let resetMatch = StatCalculator.reset(snapshot, view: .match)
        XCTAssertTrue(resetMatch.history.isEmpty)
        XCTAssertEqual(resetMatch.scores["set2"]?.home, 0)
    }

    func testScoreboardBumpDoesNotGoNegative() {
        var snapshot = MatchSnapshot.empty()
        snapshot = StatCalculator.bumpScore(snapshot, setID: .set1, side: .home, delta: 1)
        snapshot = StatCalculator.bumpScore(snapshot, setID: .set1, side: .away, delta: 1)
        snapshot = StatCalculator.bumpScore(snapshot, setID: .set1, side: .away, delta: -1)
        snapshot = StatCalculator.bumpScore(snapshot, setID: .set1, side: .away, delta: -1)
        XCTAssertEqual(snapshot.scores["set1"]?.home, 1)
        XCTAssertEqual(snapshot.scores["set1"]?.away, 0)
    }

    func testSetterHitterConnections() {
        let history = [
            HistoryEntry(setId: .set1, playerId: "p4", stat: .assists, playerLabel: "#4 Bailey"),
            HistoryEntry(setId: .set1, playerId: "p3", stat: .kills, playerLabel: "#3 Khloe"),
            HistoryEntry(setId: .set1, playerId: "p4", stat: .assists, playerLabel: "#4 Bailey"),
            HistoryEntry(setId: .set1, playerId: "p4", stat: .kills, playerLabel: "#4 Bailey"),
            HistoryEntry(setId: .set2, playerId: "p1", stat: .assists, playerLabel: "#1 Mikaela"),
            HistoryEntry(setId: .set2, playerId: "p3", stat: .kills, playerLabel: "#3 Khloe"),
        ]
        XCTAssertEqual(StatCalculator.connections(history: history, view: .set1), [
            ConnectionCount(fromId: "p4", toId: "p3", count: 1),
        ])
        XCTAssertEqual(
            StatCalculator.connections(history: history, view: .match).map { "\($0.fromId)>\($0.toId):\($0.count)" },
            ["p1>p3:1", "p4>p3:1"]
        )
    }
}

private extension StatLine {
    init(blocks: Int = 0, blockAssists: Int = 0, blockErrors: Int = 0) {
        self.init()
        self.blocks = blocks
        self.blockAssists = blockAssists
        self.blockErrors = blockErrors
    }
}
