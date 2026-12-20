import Foundation

enum StatCalculator {
    static func totalAttempts(_ line: StatLine) -> Int {
        line.kills + line.errors + line.inPlay
    }

    static func formatHitPct(kills: Int, errors: Int, attempts: Int) -> String {
        if attempts == 0 { return ".000" }
        let pct = Double(kills - errors) / Double(attempts)
        let sign = pct < 0 ? "-" : ""
        let absValue = abs(pct)
        if absValue >= 1 {
            return "\(sign)\(String(format: "%.3f", absValue))"
        }
        let formatted = String(format: "%.3f", absValue)
        return "\(sign)\(formatted.dropFirst())"
    }

    static func receiveAttempts(_ line: StatLine) -> Int {
        line.sr3 + line.sr2 + line.sr1 + line.sre
    }

    static func receivePoints(_ line: StatLine) -> Int {
        line.sr3 * 3 + line.sr2 * 2 + line.sr1
    }

    static func formatPassRating(_ line: StatLine) -> String {
        let attempts = receiveAttempts(line)
        if attempts == 0 { return "-" }
        return String(format: "%.2f", Double(receivePoints(line)) / Double(attempts))
    }

    static func blockPoints(_ line: StatLine) -> Double {
        Double(line.blocks) + Double(line.blockAssists) / 2.0
    }

    static func blockDelta(_ line: StatLine) -> Double {
        blockPoints(line) - Double(line.blockErrors)
    }

    static func formatHalf(_ value: Double) -> String {
        let halves = Int((abs(value) * 2).rounded())
        let whole = halves / 2
        if halves % 2 == 0 { return String(whole) }
        return "\(whole).5"
    }

    static func formatBlockTotal(_ line: StatLine) -> String {
        formatHalf(blockPoints(line))
    }

    static func formatBlockDelta(_ line: StatLine) -> String {
        let delta = blockDelta(line)
        if delta == 0 { return "0" }
        let text = formatHalf(delta)
        return delta > 0 ? "+\(text)" : "−\(text)"
    }

    static func formatServePct(aces: Int, serveInPlay: Int, serveErrors: Int) -> String {
        let total = aces + serveInPlay + serveErrors
        if total == 0 { return "—" }
        let pct = Int((((Double(aces + serveInPlay) / Double(total)) * 100).rounded()))
        return "\(pct)%"
    }

    static func hitPctTone(kills: Int, errors: Int, attempts: Int) -> HitPctTone? {
        if attempts < 3 { return nil }
        let pct = Double(kills - errors) / Double(attempts)
        if pct >= 0.25 { return .success }
        if pct < 0 { return .danger }
        return nil
    }

    static func line(in snapshot: MatchSnapshot, playerId: String, view: SetView) -> StatLine {
        if let setID = view.setID {
            return snapshot.stats[setID.rawValue]?[playerId] ?? .empty
        }
        return SetID.allCases.reduce(StatLine.empty) { partial, setID in
            partial + (snapshot.stats[setID.rawValue]?[playerId] ?? .empty)
        }
    }

    static func totals(in snapshot: MatchSnapshot, view: SetView) -> StatLine {
        snapshot.players.reduce(StatLine.empty) { partial, player in
            partial + line(in: snapshot, playerId: player.id, view: view)
        }
    }

    static func score(in snapshot: MatchSnapshot, setID: SetID) -> SetScore {
        snapshot.scores[setID.rawValue] ?? SetScore()
    }

    static func setsWon(_ snapshot: MatchSnapshot) -> SetScore {
        var won = SetScore()
        for setID in SetID.allCases {
            let setScore = score(in: snapshot, setID: setID)
            if setScore.home <= 0 && setScore.away <= 0 { continue }
            if setScore.home > setScore.away { won.home += 1 }
            else if setScore.away > setScore.home { won.away += 1 }
        }
        return won
    }

    static func bumpScore(_ snapshot: MatchSnapshot, setID: SetID, side: ScoreSide, delta: Int) -> MatchSnapshot {
        var next = snapshot
        var current = score(in: snapshot, setID: setID)
        let value = side == .home ? current.home : current.away
        let nextValue = max(0, value + delta)
        if nextValue == value { return snapshot }
        if side == .home { current.home = nextValue } else { current.away = nextValue }
        next.scores[setID.rawValue] = current
        return next
    }

    static func record(
        _ snapshot: MatchSnapshot,
        player: Player,
        stat: StatKey,
        setID: SetID
    ) -> MatchSnapshot {
        var next = snapshot
        var setMap = next.stats[setID.rawValue] ?? [:]
        var line = setMap[player.id] ?? .empty
        line[stat] = line[stat] + 1
        setMap[player.id] = line
        next.stats[setID.rawValue] = setMap
        next.history.append(
            HistoryEntry(setId: setID, playerId: player.id, stat: stat, playerLabel: player.tag)
        )
        return next
    }

    static func undo(_ snapshot: MatchSnapshot) -> MatchSnapshot {
        guard let last = snapshot.history.last else { return snapshot }
        var next = snapshot
        var setMap = next.stats[last.setId.rawValue] ?? [:]
        var line = setMap[last.playerId] ?? .empty
        line[last.stat] = max(0, line[last.stat] - 1)
        setMap[last.playerId] = line
        next.stats[last.setId.rawValue] = setMap
        next.history.removeLast()
        return next
    }

    static func reset(_ snapshot: MatchSnapshot, view: SetView) -> MatchSnapshot {
        var next = snapshot
        if view == .match {
            next.stats = MatchSnapshot.empty().stats
            next.history = []
            next.scores = MatchSnapshot.empty().scores
            return next
        }
        guard let setID = view.setID else { return snapshot }
        next.stats[setID.rawValue] = [:]
        next.history.removeAll { $0.setId == setID }
        next.scores[setID.rawValue] = SetScore()
        return next
    }

    static func connections(history: [HistoryEntry], view: SetView) -> [ConnectionCount] {
        var tallies: [String: ConnectionCount] = [:]
        guard history.count >= 2 else { return [] }
        for index in 0..<(history.count - 1) {
            let from = history[index]
            let to = history[index + 1]
            guard from.stat == .assists, to.stat == .kills else { continue }
            guard from.setId == to.setId else { continue }
            if let setID = view.setID, from.setId != setID { continue }
            guard from.playerId != to.playerId else { continue }
            let key = "\(from.playerId)\u{0}\(to.playerId)"
            var current = tallies[key] ?? ConnectionCount(fromId: from.playerId, toId: to.playerId, count: 0)
            current.count += 1
            tallies[key] = current
        }
        return tallies.values.sorted {
            if $0.count != $1.count { return $0.count > $1.count }
            if $0.fromId != $1.fromId { return $0.fromId < $1.fromId }
            return $0.toId < $1.toId
        }
    }
}

enum HitPctTone {
    case success
    case danger
}

enum ScoreSide {
    case home
    case away
}
