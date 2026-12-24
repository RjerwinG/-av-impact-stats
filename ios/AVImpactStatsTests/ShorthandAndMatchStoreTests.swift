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
        XCTAssertEqual(StatCategory.attack.options.map(\.label), ["Kill", "In-Play", "Assist", "Error"])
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

    func testRotationAdvanceAndLiberoReplacementPersist() throws {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("impact-rotation-\(UUID().uuidString).json")
        let persistence = FileMatchPersistence(fileURL: url)
        let store = MatchStore(persistence: persistence, snapshot: .empty())

        XCTAssertEqual(store.rotation.order, ["p1", "p2", "p3", "p4", "p5", "p6"])
        XCTAssertEqual(store.rotation.position(of: "p1"), .one)

        store.designateLibero("p8")
        store.bringLiberoIn()
        XCTAssertEqual(store.rotation.liberoId, "p8")
        XCTAssertEqual(store.rotation.liberoReplacedId, "p5")
        XCTAssertTrue(store.rotation.isLiberoActive)
        XCTAssertEqual(store.rotation.order, ["p1", "p2", "p3", "p4", "p5", "p6"])
        XCTAssertFalse(store.snapshot.players.first { $0.id == "p8" }?.onCourt ?? true)
        XCTAssertTrue(store.snapshot.players.first { $0.id == "p5" }?.onCourt ?? false)
        XCTAssertEqual(store.rotation.position(of: "p5"), .five)
        XCTAssertEqual(store.onCourtPlayers.map(\.id), ["p1", "p2", "p3", "p4", "p5", "p6"])

        store.advanceRotation()
        XCTAssertEqual(store.rotation.order.first, "p2")
        XCTAssertEqual(store.rotation.order.contains("p5"), true)
        XCTAssertEqual(store.rotation.order.contains("p8"), false)
        XCTAssertFalse(store.rotation.isLiberoActive)
        XCTAssertEqual(store.rotation.liberoReplacedId, "p5")
        XCTAssertEqual(store.onCourtPlayers.first?.id, "p2")
        XCTAssertEqual(store.onCourtPlayers.count, 6)

        let reloaded = MatchStore(persistence: FileMatchPersistence(fileURL: url))
        XCTAssertEqual(reloaded.rotation.liberoId, "p8")
        XCTAssertEqual(reloaded.rotation.liberoReplacedId, "p5")
        XCTAssertEqual(reloaded.rotation.order, store.rotation.order)
        try? FileManager.default.removeItem(at: url)
    }

    func testLegacySnapshotWithoutRotationStillLoads() throws {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("impact-legacy-\(UUID().uuidString).json")
        let legacy = """
        {"matchLabel":"Home Club vs. Opponent","activeView":"set1","players":[{"id":"p1","number":"1","name":"Mikaela Rae Garcia","onCourt":true},{"id":"p2","number":"2","name":"Sa’mya Ritchie","onCourt":true},{"id":"p3","number":"3","name":"Khloe Holeman","onCourt":true},{"id":"p4","number":"4","name":"Bailey Lewis","onCourt":true},{"id":"p5","number":"5","name":"Brenna McBryde","onCourt":true},{"id":"p6","number":"6","name":"Aubrey Haubruge","onCourt":true}],"stats":{"set1":{},"set2":{},"set3":{},"set4":{},"set5":{}},"history":[],"scores":{"set1":{"home":3,"away":1},"set2":{"home":0,"away":0},"set3":{"home":0,"away":0},"set4":{"home":0,"away":0},"set5":{"home":0,"away":0}},"clubName":"Home Club","opponentName":"Opponent"}
        """
        try legacy.write(to: url, atomically: true, encoding: .utf8)
        let store = MatchStore(persistence: FileMatchPersistence(fileURL: url))
        XCTAssertEqual(store.snapshot.scores["set1"]?.home, 3)
        XCTAssertEqual(store.rotation.order, ["p1", "p2", "p3", "p4", "p5", "p6"])
        XCTAssertEqual(store.snapshot.players.first { $0.id == "p1" }?.shownPositionCode, "")
        try? FileManager.default.removeItem(at: url)
    }

    func testPositionCodeLDesignatesLiberoWithoutReorderingSix() {
        let store = MatchStore(persistence: MemoryMatchPersistence(), snapshot: .empty())
        store.updatePlayer(id: "p4", positionCode: "s")
        store.updatePlayer(id: "p8", positionCode: "l")
        XCTAssertEqual(store.snapshot.players.first { $0.id == "p4" }?.shownPositionCode, "S")
        XCTAssertEqual(store.rotation.liberoId, "p8")
        XCTAssertEqual(store.rotation.order, ["p1", "p2", "p3", "p4", "p5", "p6"])
        store.updatePlayer(id: "p3", positionCode: "OH")
        store.updatePlayer(id: "p6", positionCode: "OH")
        XCTAssertEqual(store.snapshot.players.first { $0.id == "p3" }?.shownPositionCode, "OH")
        XCTAssertEqual(store.snapshot.players.first { $0.id == "p6" }?.shownPositionCode, "OH")
    }

    func testResetPositionsRestoresStartingLineupWithoutClearingStats() {
        let store = MatchStore(persistence: MemoryMatchPersistence(), snapshot: .empty())
        store.updatePlayer(id: "p1", positionCode: "S")
        store.updatePlayer(id: "p8", positionCode: "L")
        store.bringLiberoIn()
        XCTAssertEqual(store.startingRotationForActiveSet().order, ["p1", "p2", "p3", "p4", "p5", "p6"])
        XCTAssertTrue(store.startingRotationForActiveSet().isLiberoActive)

        store.recordTap(playerID: "p3", stat: .kills)
        store.bumpScore(side: .home, delta: 1)
        store.advanceRotation()
        store.swap(outID: "p2", inID: "p10")
        XCTAssertEqual(store.rotation.order.first, "p10")
        XCTAssertEqual(store.line(for: "p3").kills, 1)
        XCTAssertEqual(store.snapshot.scores["set1"]?.home, 1)

        store.resetPositions()
        XCTAssertEqual(store.rotation.order, ["p1", "p2", "p3", "p4", "p5", "p6"])
        XCTAssertTrue(store.rotation.isLiberoActive)
        XCTAssertEqual(store.rotation.liberoId, "p8")
        XCTAssertEqual(store.line(for: "p3").kills, 1)
        XCTAssertEqual(store.snapshot.scores["set1"]?.home, 1)
        XCTAssertEqual(store.snapshot.history.count, 1)
        XCTAssertEqual(store.snapshot.players.first { $0.id == "p1" }?.shownPositionCode, "S")
        XCTAssertEqual(store.snapshot.players.first { $0.id == "p8" }?.shownPositionCode, "L")
        XCTAssertEqual(store.snapshot.players.first { $0.id == "p1" }?.name, "Mikaela Rae Garcia")
        XCTAssertEqual(store.snapshot.players.first { $0.id == "p1" }?.number, "1")
        XCTAssertTrue(store.canUndoPositions)

        store.undoLast()
        XCTAssertEqual(store.rotation.order.first, "p10")
        XCTAssertEqual(store.line(for: "p3").kills, 1)
        XCTAssertEqual(store.snapshot.scores["set1"]?.home, 1)

        store.resetCurrentView()
        XCTAssertEqual(store.line(for: "p3").kills, 0)
        XCTAssertEqual(store.snapshot.scores["set1"]?.home, 0)
        XCTAssertEqual(store.rotation.order.first, "p10")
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
