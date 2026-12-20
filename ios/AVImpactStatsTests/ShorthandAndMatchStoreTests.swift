import XCTest
@testable import AVImpactStats

final class ShorthandAndMatchStoreTests: XCTestCase {
    func testShorthandParsesJerseyAndStatCodes() {
        let players = RosterDefaults.players
        XCTAssertEqual(hits("3 K", players), ["p3:kills"])
        XCTAssertEqual(hits("3K", players), ["p3:kills"])
        XCTAssertEqual(hits("#4 Err", players), ["p4:errors"])
        XCTAssertEqual(hits("5 Dig", players), ["p5:digs"])
        XCTAssertEqual(hits("6 Blk", players), ["p6:blocks"])
        XCTAssertEqual(hits("6 BA", players), ["p6:blockAssists"])
        XCTAssertEqual(hits("21 BE", players), ["p21:blockErrors"])
        XCTAssertEqual(hits("1 SR3", players), ["p1:sr3"])
        XCTAssertEqual(hits("4 SRE", players), ["p4:sre"])
        XCTAssertEqual(hits("4 Ace", players), ["p4:aces"])
        XCTAssertEqual(hits("2 In", players), ["p2:serveInPlay"])
        XCTAssertEqual(hits("2 SE", players), ["p2:serveErrors"])
        XCTAssertEqual(hits("Khloe kill", players), ["p3:kills"])
        XCTAssertEqual(hits("Bailey assist", players), ["p4:assists"])
        XCTAssertEqual(hits("Mikey ace", players), ["p1:aces"])
        XCTAssertEqual(hits("Chloe dig", players), ["p3:digs"])
    }

    func testShorthandAssistKillCombo() {
        XCTAssertEqual(hits("Bailey to Khloe K", RosterDefaults.players), ["p4:assists", "p3:kills"])
        XCTAssertEqual(hits("4 to 3 kill", RosterDefaults.players), ["p4:assists", "p3:kills"])
    }

    func testShorthandReceiveNeedsRating() {
        let result = ShorthandParser.parse("Brenna SR", players: RosterDefaults.players)
        XCTAssertEqual(result, .needsReceiveRating(RosterDefaults.players[4]))
        XCTAssertEqual(hits("1 pass three", RosterDefaults.players), ["p1:sr3"])
        XCTAssertEqual(hits("1 pass 3", RosterDefaults.players), ["p1:sr3"])
    }

    func testSubOutChoiceOpensModalWhenBenchHasPlayers() {
        XCTAssertEqual(SubOutChoice.from(benchCount: 0), .direct)
        XCTAssertEqual(SubOutChoice.from(benchCount: 5), .modal)
    }

    func testMatchStoreLogsShorthandSubOutAndImpact() {
        let store = MatchStore(persistence: MemoryMatchPersistence(), snapshot: .empty())
        store.shorthandText = "3 K"
        store.submitShorthand()
        XCTAssertEqual(store.line(for: "p3").kills, 1)
        XCTAssertEqual(store.viewTotals.kills, 1)

        store.shorthandText = "4 Ast"
        store.submitShorthand()
        store.shorthandText = "3 Kill"
        store.submitShorthand()
        XCTAssertEqual(store.connections.first?.fromId, "p4")
        XCTAssertEqual(store.connections.first?.toId, "p3")
        XCTAssertEqual(store.viewTotals.kills, 2)
        XCTAssertEqual(
            StatCalculator.formatHitPct(
                kills: store.viewTotals.kills,
                errors: store.viewTotals.errors,
                attempts: StatCalculator.totalAttempts(store.viewTotals)
            ),
            "1.000"
        )

        store.handleSubOut(playerID: "p1")
        XCTAssertEqual(store.subOutPlayerID, "p1")
        store.confirmSubIn(benchPlayerID: "p8")
        XCTAssertFalse(store.snapshot.players.first { $0.id == "p1" }?.onCourt ?? true)
        XCTAssertTrue(store.snapshot.players.first { $0.id == "p8" }?.onCourt ?? false)
        XCTAssertEqual(store.onCourtPlayers.count, 6)
        XCTAssertNil(store.subOutPlayerID)

        store.undoLast()
        XCTAssertEqual(store.line(for: "p3").kills, 1)
    }

    func testCategoryDropdownRecordsAttackStat() {
        let store = MatchStore(persistence: MemoryMatchPersistence(), snapshot: .empty())
        store.openStatMenu(playerID: "p3", category: .attack)
        XCTAssertEqual(store.pendingStatMenu?.category, .attack)
        XCTAssertEqual(StatCategory.attack.options.map(\.label), ["Kill", "Attack Error", "In-Play", "Assist"])
        store.recordPendingMenuStat(.kills)
        XCTAssertEqual(store.line(for: "p3").kills, 1)
        XCTAssertNil(store.pendingStatMenu)
    }

    func testMatchStorePersistsAndReloads() throws {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("impact-store-\(UUID().uuidString).json")
        let persistence = FileMatchPersistence(fileURL: url)
        let store = MatchStore(persistence: persistence, snapshot: .empty())
        store.recordTap(playerID: "p5", stat: .digs)
        store.bumpScore(side: .home, delta: 1)

        let reloaded = MatchStore(persistence: FileMatchPersistence(fileURL: url))
        XCTAssertEqual(reloaded.line(for: "p5").digs, 1)
        XCTAssertEqual(reloaded.snapshot.scores["set1"]?.home, 1)
        try? FileManager.default.removeItem(at: url)
    }

    private func hits(_ text: String, _ players: [Player]) -> [String] {
        switch ShorthandParser.parse(text, players: players) {
        case .hits(let hits):
            return hits.map { "\($0.player.id):\($0.stat.rawValue)" }
        default:
            return []
        }
    }
}
