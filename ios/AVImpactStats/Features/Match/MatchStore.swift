import Foundation
import Observation

@Observable
final class MatchStore {
    private(set) var snapshot: MatchSnapshot
    var shorthandText = ""
    var shorthandMessage: String?
    var subOutPlayerID: String?
    var pendingReceivePlayerID: String?
    var pendingBlockPlayerID: String?
    var pendingStatMenu: PendingStatMenu?
    var selectedTab: AppTab = .court

    private let persistence: MatchPersisting

    init(persistence: MatchPersisting = FileMatchPersistence(), snapshot: MatchSnapshot? = nil) {
        self.persistence = persistence
        self.snapshot = snapshot ?? persistence.load() ?? .empty()
        sanitizeSnapshot()
        applyLaunchOverrides()
    }

    var isMatchView: Bool { snapshot.activeView == .match }

    var rotation: RotationState {
        RotationState.sanitized(snapshot.rotation, players: snapshot.players)
    }

    var canUndoPositions: Bool { snapshot.lastLineupAction == "positions" && snapshot.positionUndo != nil }

    private var lineupSetId: String {
        snapshot.activeView.setID?.rawValue ?? SetID.set1.rawValue
    }

    private func setHasStartedPlay(_ setId: String) -> Bool {
        if snapshot.rotatedSets?[setId] == true { return true }
        if snapshot.history.contains(where: { $0.setId.rawValue == setId }) { return true }
        let score = snapshot.scores[setId]
        return (score?.home ?? 0) > 0 || (score?.away ?? 0) > 0
    }

    private func rememberStartingRotation(_ rotation: RotationState) {
        let setId = lineupSetId
        guard !setHasStartedPlay(setId) else { return }
        var starts = snapshot.startingRotations ?? [:]
        starts[setId] = rotation
        snapshot.startingRotations = starts
    }

    private func applyLineup(players: [Player], rotation: RotationState, startedPlay: Bool = false) {
        snapshot.players = players
        snapshot.rotation = rotation
        if startedPlay {
            var rotated = snapshot.rotatedSets ?? [:]
            rotated[lineupSetId] = true
            snapshot.rotatedSets = rotated
        } else {
            rememberStartingRotation(rotation)
        }
    }

    func startingRotationForActiveSet() -> RotationState {
        let setId = lineupSetId
        if let saved = snapshot.startingRotations?[setId] {
            return RotationState.sanitized(saved, players: snapshot.players)
        }
        return rotation
    }

    var onCourtPlayers: [Player] {
        RotationLogic.startingSix(rotation, players: snapshot.players)
    }

    var benchPlayers: [Player] {
        snapshot.players.filter { player in
            !player.onCourt && !(rotation.isLiberoActive && player.id == rotation.liberoId)
        }
    }

    var designatedLibero: Player? {
        snapshot.players.first { $0.id == rotation.liberoId }
    }

    var courtIsFull: Bool { onCourtPlayers.count >= RosterDefaults.maxOnCourt }

    var lastEntry: HistoryEntry? { snapshot.history.last }

    var viewTotals: StatLine {
        StatCalculator.totals(in: snapshot, view: snapshot.activeView)
    }

    var connections: [ConnectionCount] {
        StatCalculator.connections(history: snapshot.history, view: snapshot.activeView)
    }

    var subOutPlayer: Player? {
        snapshot.players.first { $0.id == subOutPlayerID }
    }

    func line(for playerId: String) -> StatLine {
        StatCalculator.line(in: snapshot, playerId: playerId, view: snapshot.activeView)
    }

    func setActiveView(_ view: SetView) {
        snapshot.activeView = view
        if let setID = view.setID {
            var starts = snapshot.startingRotations ?? [:]
            if starts[setID.rawValue] == nil {
                starts[setID.rawValue] = rotation
                snapshot.startingRotations = starts
            }
        }
        persist()
    }

    func record(player: Player, stat: StatKey) {
        guard let setID = snapshot.activeView.setID else { return }
        snapshot = StatCalculator.record(snapshot, player: player, stat: stat, setID: setID)
        snapshot.lastLineupAction = nil
        persist()
    }

    func recordTap(playerID: String, stat: StatKey) {
        guard let player = snapshot.players.first(where: { $0.id == playerID }) else { return }
        record(player: player, stat: stat)
    }

    func openStatMenu(playerID: String, category: StatCategory) {
        guard !isMatchView else { return }
        pendingStatMenu = PendingStatMenu(playerID: playerID, category: category)
    }

    func recordPendingMenuStat(_ stat: StatKey) {
        if let playerID = pendingStatMenu?.playerID {
            recordTap(playerID: playerID, stat: stat)
        }
        pendingStatMenu = nil
        pendingReceivePlayerID = nil
        pendingBlockPlayerID = nil
        shorthandText = ""
    }

    func cancelStatMenu() {
        pendingStatMenu = nil
        pendingReceivePlayerID = nil
        pendingBlockPlayerID = nil
    }

    func undoLast() {
        if snapshot.lastLineupAction == "positions", let undo = snapshot.positionUndo {
            snapshot.rotation = undo.rotation
            snapshot.players = snapshot.players.map { player in
                var next = player
                if let onCourt = undo.onCourt[player.id] {
                    next.onCourt = onCourt
                }
                return next
            }
            snapshot.positionUndo = nil
            snapshot.lastLineupAction = nil
            persist()
            return
        }
        snapshot = StatCalculator.undo(snapshot)
        persist()
    }

    func resetCurrentView() {
        snapshot = StatCalculator.reset(snapshot, view: snapshot.activeView)
        if snapshot.activeView == .match {
            snapshot.rotatedSets = [:]
        } else if let setID = snapshot.activeView.setID {
            var rotated = snapshot.rotatedSets ?? [:]
            rotated[setID.rawValue] = false
            snapshot.rotatedSets = rotated
        }
        persist()
    }

    func resetPositions() {
        var onCourt: [String: Bool] = [:]
        for player in snapshot.players {
            onCourt[player.id] = player.onCourt
        }
        snapshot.positionUndo = PositionUndoState(rotation: rotation, onCourt: onCourt)
        snapshot.lastLineupAction = "positions"
        let lined = RotationLogic.restoreStartingLineup(
            start: startingRotationForActiveSet(),
            players: snapshot.players
        )
        snapshot.players = lined.players
        snapshot.rotation = lined.rotation
        persist()
    }

    func bumpScore(side: ScoreSide, delta: Int) {
        guard let setID = snapshot.activeView.setID else { return }
        snapshot = StatCalculator.bumpScore(snapshot, setID: setID, side: side, delta: delta)
        persist()
    }

    func submitShorthand() {
        let result = ShorthandParser.parse(shorthandText, players: snapshot.players)
        switch result {
        case .hits(let hits):
            guard !isMatchView else {
                shorthandMessage = "Switch to Set 1–5 to record live stats."
                return
            }
            for hit in hits {
                record(player: hit.player, stat: hit.stat)
            }
            shorthandMessage = hits.map { "\($0.player.compactLabel) \($0.stat.shortLabel)" }.joined(separator: " · ")
            shorthandText = ""
        case .needsReceiveRating(let player):
            pendingStatMenu = PendingStatMenu(playerID: player.id, category: .receive)
            shorthandMessage = "Rate \(player.compactLabel) receive: SR3, SR2, or SR1"
        case .needsBlockChoice(let player):
            pendingStatMenu = PendingStatMenu(playerID: player.id, category: .defense)
            shorthandMessage = "Choose Dig, +1 Block, +0.5 Assist, or −1 Error for \(player.compactLabel)"
        case .unrecognized(let message):
            shorthandMessage = message.hasPrefix(shorthandText) || message.contains("needs")
                ? message
                : "Could not read “\(shorthandText)”. Try 3 K, 4 SR3, or Bailey to Khloe K."
        }
    }

    func handleSubOut(playerID: String) {
        if SubOutChoice.from(benchCount: benchPlayers.count) == .modal {
            subOutPlayerID = playerID
            return
        }
        movePlayer(playerID, toCourt: false)
    }

    func confirmSubIn(benchPlayerID: String) {
        guard let outID = subOutPlayerID else { return }
        swap(outID: outID, inID: benchPlayerID)
        subOutPlayerID = nil
    }

    func justSubOut() {
        guard let outID = subOutPlayerID else { return }
        movePlayer(outID, toCourt: false)
        subOutPlayerID = nil
    }

    func cancelSubOut() {
        subOutPlayerID = nil
    }

    func movePlayer(_ id: String, toCourt: Bool) {
        if toCourt && courtIsFull { return }
        let lined = RotationLogic.moveCourtStatus(
            state: rotation,
            players: snapshot.players,
            playerId: id,
            toCourt: toCourt
        )
        applyLineup(players: lined.players, rotation: lined.rotation)
        persist()
    }

    func swap(outID: String, inID: String) {
        guard snapshot.players.contains(where: { $0.id == outID }),
              snapshot.players.contains(where: { $0.id == inID })
        else { return }
        let lined = RotationLogic.replace(
            state: rotation,
            players: snapshot.players,
            outId: outID,
            inId: inID
        )
        applyLineup(players: lined.players, rotation: lined.rotation)
        persist()
    }

    func advanceRotation() {
        let lined = RotationLogic.rotateOnce(state: rotation, players: snapshot.players)
        applyLineup(players: lined.players, rotation: lined.rotation, startedPlay: true)
        persist()
    }

    func cycleCourtPosition(playerID: String) {
        let next = RotationLogic.cyclePlayerPosition(rotation, playerId: playerID)
        applyLineup(players: snapshot.players, rotation: next)
        persist()
    }

    func designateLibero(_ playerID: String?) {
        let previousLiberoId = rotation.liberoId
        snapshot.rotation = RotationLogic.designateLibero(rotation, liberoId: playerID)
        snapshot.players = snapshot.players.map { player in
            var next = player
            if let playerID, player.id == playerID {
                next.positionCode = "L"
            } else if player.id == previousLiberoId, player.id != playerID, player.shownPositionCode == "L" {
                next.positionCode = ""
            }
            return next
        }
        rememberStartingRotation(rotation)
        persist()
    }

    func bringLiberoIn() {
        let lined = RotationLogic.bringLiberoIn(state: rotation, players: snapshot.players)
        applyLineup(players: lined.players, rotation: lined.rotation)
        persist()
    }

    func takeLiberoOut() {
        let lined = RotationLogic.takeLiberoOut(state: rotation, players: snapshot.players)
        applyLineup(players: lined.players, rotation: lined.rotation)
        persist()
    }

    func updateMatchLabel(_ label: String) {
        snapshot.matchLabel = label
        persist()
    }

    func updateClubName(_ name: String) {
        snapshot.clubName = name
        if snapshot.matchLabel.hasSuffix(" vs. Opponent") || snapshot.matchLabel == "Home Club vs. Opponent" {
            snapshot.matchLabel = "\(name.trimmingCharacters(in: .whitespacesAndNewlines).ifEmpty("Home Club")) vs. Opponent"
        }
        persist()
    }

    func updateOpponentName(_ name: String) {
        snapshot.opponentName = name
        persist()
    }

    func updatePlayer(id: String, number: String? = nil, name: String? = nil, positionCode: String? = nil) {
        snapshot.players = snapshot.players.map { player in
            guard player.id == id else { return player }
            var next = player
            if let number { next.number = number }
            if let name { next.name = name }
            if let positionCode {
                next.positionCode = PositionCodes.normalize(positionCode)
            }
            return next
        }
        if let positionCode {
            let code = PositionCodes.normalize(positionCode)
            if code == "L" {
                snapshot.players = snapshot.players.map { player in
                    guard player.id != id, player.shownPositionCode == "L" else { return player }
                    var next = player
                    next.positionCode = ""
                    return next
                }
                snapshot.rotation = RotationLogic.designateLibero(rotation, liberoId: id)
                rememberStartingRotation(rotation)
            } else if rotation.liberoId == id {
                snapshot.rotation = RotationLogic.designateLibero(rotation, liberoId: nil)
                rememberStartingRotation(rotation)
            }
        }
        persist()
    }

    func addPlayer(number: String, name: String, toCourt: Bool) {
        let trimmedName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let trimmedNumber = number.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmedName.isEmpty || !trimmedNumber.isEmpty else { return }
        let player = Player(
            id: "p\(Int(Date().timeIntervalSince1970 * 1000))",
            number: trimmedNumber.isEmpty ? String(snapshot.players.count + 1) : trimmedNumber,
            name: trimmedName.isEmpty ? "Player \(trimmedNumber)" : trimmedName,
            onCourt: toCourt && !courtIsFull,
            positionCode: nil
        )
        snapshot.players.append(player)
        snapshot.rotation = RotationState.sanitized(rotation, players: snapshot.players)
        persist()
    }

    func removePlayer(id: String) {
        guard snapshot.players.count > 1 else { return }
        snapshot.rotation = RotationLogic.removePlayer(rotation, players: snapshot.players, playerId: id)
        snapshot.players.removeAll { $0.id == id }
        persist()
    }

    func applyLaunchOverrides() {
        let args = ProcessInfo.processInfo.arguments
        if args.contains("-uiTesting") || args.contains("-resetMatch") {
            persistence.reset()
            snapshot = .empty()
            persist()
        }
        if args.contains("-seedDemo") {
            seedDemoMatch()
        }
        if args.contains("-openSubOut") {
            selectedTab = .court
            subOutPlayerID = onCourtPlayers.first?.id
        }
        if args.contains("-openImpact") {
            selectedTab = .impact
        }
        if args.contains("-openAttackMenu") {
            selectedTab = .court
            pendingStatMenu = PendingStatMenu(playerID: "p3", category: .attack)
        }
    }

    func seedDemoMatch() {
        snapshot = .empty()
        snapshot.activeView = .set1
        snapshot.scores["set1"] = SetScore(home: 12, away: 9)
        let plays: [(String, StatKey)] = [
            ("p4", .assists),
            ("p3", .kills),
            ("p3", .kills),
            ("p3", .inPlay),
            ("p2", .errors),
            ("p5", .digs),
            ("p5", .digs),
            ("p6", .blocks),
            ("p6", .blockAssists),
            ("p1", .sr3),
            ("p1", .sr2),
            ("p4", .sre),
            ("p4", .aces),
            ("p6", .serveInPlay),
            ("p2", .serveErrors),
        ]
        for (playerID, stat) in plays {
            if let player = snapshot.players.first(where: { $0.id == playerID }) {
                snapshot = StatCalculator.record(snapshot, player: player, stat: stat, setID: .set1)
            }
        }
        persist()
    }

    private func persist() {
        persistence.save(snapshot)
    }

    private func sanitizeSnapshot() {
        if snapshot.players.isEmpty {
            snapshot.players = RosterDefaults.players
        }
        snapshot.players = snapshot.players.map { player in
            var next = player
            let code = PositionCodes.normalize(player.positionCode)
            next.positionCode = code.isEmpty ? nil : code
            return next
        }
        for setID in SetID.allCases {
            if snapshot.stats[setID.rawValue] == nil {
                snapshot.stats[setID.rawValue] = [:]
            }
            if snapshot.scores[setID.rawValue] == nil {
                snapshot.scores[setID.rawValue] = SetScore()
            }
        }
        if snapshot.clubName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            snapshot.clubName = "Home Club"
        }
        if snapshot.opponentName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            snapshot.opponentName = "Opponent"
        }
        snapshot.rotation = RotationState.sanitized(snapshot.rotation, players: snapshot.players)
        snapshot.players = RotationLogic.syncStartingSix(rotation, players: snapshot.players)
        var starts = snapshot.startingRotations ?? [:]
        for setID in SetID.allCases where starts[setID.rawValue] == nil {
            starts[setID.rawValue] = rotation
        }
        snapshot.startingRotations = starts.mapValues { RotationState.sanitized($0, players: snapshot.players) }
    }
}

enum AppTab: String, Hashable {
    case court
    case impact
    case roster
}

private extension String {
    func ifEmpty(_ fallback: String) -> String {
        trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? fallback : self
    }
}
