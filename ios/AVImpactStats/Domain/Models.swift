import Foundation

enum StatKey: String, Codable, CaseIterable, Hashable {
    case kills
    case errors
    case inPlay
    case assists
    case digs
    case blocks
    case blockAssists
    case blockErrors
    case sr
    case sr3
    case sr2
    case sr1
    case sre
    case aces
    case serveInPlay
    case serveErrors

    var shortLabel: String {
        switch self {
        case .kills: return "Kill"
        case .errors: return "Err"
        case .inPlay: return "In-Play"
        case .assists: return "Ast"
        case .digs: return "Dig"
        case .blocks: return "Blk"
        case .blockAssists: return "BA"
        case .blockErrors: return "BE"
        case .sr: return "SR"
        case .sr3: return "SR3"
        case .sr2: return "SR2"
        case .sr1: return "SR1"
        case .sre: return "SRE"
        case .aces: return "Ace"
        case .serveInPlay: return "In"
        case .serveErrors: return "SE"
        }
    }

    var spokenLabel: String {
        switch self {
        case .kills: return "Kill"
        case .errors: return "Attack Error"
        case .inPlay: return "In-Play"
        case .assists: return "Assist"
        case .digs: return "Dig"
        case .blocks: return "Block"
        case .blockAssists: return "Block Assist"
        case .blockErrors: return "Block Error"
        case .sr: return "Serve Receive"
        case .sr3: return "Receive 3"
        case .sr2: return "Receive 2"
        case .sr1: return "Receive 1"
        case .sre: return "Receive Error"
        case .aces: return "Ace"
        case .serveInPlay: return "Serve In"
        case .serveErrors: return "Serve Error"
        }
    }
}

enum SetID: String, Codable, CaseIterable, Hashable {
    case set1, set2, set3, set4, set5

    var label: String {
        switch self {
        case .set1: return "Set 1"
        case .set2: return "Set 2"
        case .set3: return "Set 3"
        case .set4: return "Set 4"
        case .set5: return "Set 5"
        }
    }

    var chipLabel: String {
        "S-\(rawValue.dropFirst(3))"
    }
}

enum SetView: String, Codable, CaseIterable, Hashable {
    case set1, set2, set3, set4, set5, match

    var setID: SetID? {
        SetID(rawValue: rawValue)
    }

    var label: String {
        switch self {
        case .match: return "Match"
        default: return setID?.label ?? rawValue
        }
    }

    var chipLabel: String {
        self == .match ? "Match Total" : (setID?.chipLabel ?? rawValue)
    }
}

enum PositionCodes {
    static let standard = ["L", "S", "OH", "MB", "OPP", "DS"]

    static func normalize(_ raw: String?) -> String {
        let cleaned = (raw ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .uppercased()
            .filter { $0.isLetter || $0.isNumber }
        return String(cleaned.prefix(6))
    }
}

struct Player: Codable, Identifiable, Equatable, Hashable {
    var id: String
    var number: String
    var name: String
    var onCourt: Bool
    var positionCode: String?

    var shownPositionCode: String {
        PositionCodes.normalize(positionCode)
    }

    var tag: String {
        number.isEmpty ? name : "#\(number) \(name)"
    }

    var compactLabel: String {
        let first = name.split(separator: " ").first.map(String.init) ?? name
        if !number.isEmpty && !first.isEmpty { return "#\(number) \(first)" }
        if !first.isEmpty { return first }
        if !number.isEmpty { return "#\(number)" }
        return "Player"
    }

    var shortCourtName: String {
        let parts = name.split(whereSeparator: \.isWhitespace).map(String.init)
        guard let first = parts.first else { return name }
        guard parts.count > 1, let last = parts.last, let initial = last.first else { return first }
        return "\(first) \(initial)."
    }
}

struct StatLine: Codable, Equatable, Hashable {
    var kills = 0
    var errors = 0
    var inPlay = 0
    var assists = 0
    var digs = 0
    var blocks = 0
    var blockAssists = 0
    var blockErrors = 0
    var sr = 0
    var sr3 = 0
    var sr2 = 0
    var sr1 = 0
    var sre = 0
    var aces = 0
    var serveInPlay = 0
    var serveErrors = 0

    static let empty = StatLine()

    subscript(_ key: StatKey) -> Int {
        get {
            switch key {
            case .kills: return kills
            case .errors: return errors
            case .inPlay: return inPlay
            case .assists: return assists
            case .digs: return digs
            case .blocks: return blocks
            case .blockAssists: return blockAssists
            case .blockErrors: return blockErrors
            case .sr: return sr
            case .sr3: return sr3
            case .sr2: return sr2
            case .sr1: return sr1
            case .sre: return sre
            case .aces: return aces
            case .serveInPlay: return serveInPlay
            case .serveErrors: return serveErrors
            }
        }
        set {
            let value = max(0, newValue)
            switch key {
            case .kills: kills = value
            case .errors: errors = value
            case .inPlay: inPlay = value
            case .assists: assists = value
            case .digs: digs = value
            case .blocks: blocks = value
            case .blockAssists: blockAssists = value
            case .blockErrors: blockErrors = value
            case .sr: sr = value
            case .sr3: sr3 = value
            case .sr2: sr2 = value
            case .sr1: sr1 = value
            case .sre: sre = value
            case .aces: aces = value
            case .serveInPlay: serveInPlay = value
            case .serveErrors: serveErrors = value
            }
        }
    }

    static func + (lhs: StatLine, rhs: StatLine) -> StatLine {
        var next = StatLine()
        for key in StatKey.allCases {
            next[key] = lhs[key] + rhs[key]
        }
        return next
    }
}

struct HistoryEntry: Codable, Equatable, Hashable {
    var setId: SetID
    var playerId: String
    var stat: StatKey
    var playerLabel: String
}

struct SetScore: Codable, Equatable, Hashable {
    var home: Int = 0
    var away: Int = 0
}

struct ConnectionCount: Equatable, Hashable {
    var fromId: String
    var toId: String
    var count: Int
}

struct MatchSnapshot: Codable, Equatable {
    var matchLabel: String
    var activeView: SetView
    var players: [Player]
    var stats: [String: [String: StatLine]]
    var history: [HistoryEntry]
    var scores: [String: SetScore]
    var clubName: String
    var opponentName: String
    var rotation: RotationState?
    var startingRotations: [String: RotationState]?
    var rotatedSets: [String: Bool]?
    var positionUndo: PositionUndoState?
    var lastLineupAction: String?

    static func empty() -> MatchSnapshot {
        var stats: [String: [String: StatLine]] = [:]
        var scores: [String: SetScore] = [:]
        for setID in SetID.allCases {
            stats[setID.rawValue] = [:]
            scores[setID.rawValue] = SetScore()
        }
        return MatchSnapshot(
            matchLabel: "Home Club vs. Opponent",
            activeView: .set1,
            players: RosterDefaults.players,
            stats: stats,
            history: [],
            scores: scores,
            clubName: "Home Club",
            opponentName: "Opponent",
            rotation: RotationState.sanitized(nil, players: RosterDefaults.players),
            startingRotations: nil,
            rotatedSets: nil,
            positionUndo: nil,
            lastLineupAction: nil
        )
    }
}

struct PositionUndoState: Codable, Equatable {
    var rotation: RotationState
    var onCourt: [String: Bool]
}

enum RosterDefaults {
    static let maxOnCourt = 6

    static let players: [Player] = [
        Player(id: "p1", number: "1", name: "Mikaela Rae Garcia", onCourt: true, positionCode: nil),
        Player(id: "p2", number: "2", name: "Sa’mya Ritchie", onCourt: true, positionCode: nil),
        Player(id: "p3", number: "3", name: "Khloe Holeman", onCourt: true, positionCode: nil),
        Player(id: "p4", number: "4", name: "Bailey Lewis", onCourt: true, positionCode: nil),
        Player(id: "p5", number: "5", name: "Brenna McBryde", onCourt: true, positionCode: nil),
        Player(id: "p6", number: "6", name: "Aubrey Haubruge", onCourt: true, positionCode: nil),
        Player(id: "p8", number: "8", name: "Leila Parkhurst", onCourt: false, positionCode: nil),
        Player(id: "p10", number: "10", name: "Carine Chikwelu", onCourt: false, positionCode: nil),
        Player(id: "p21", number: "21", name: "Madison Rothgery", onCourt: false, positionCode: nil),
        Player(id: "p22", number: "22", name: "Kaci Burton", onCourt: false, positionCode: nil),
        Player(id: "p77", number: "77", name: "Natalia Serrano", onCourt: false, positionCode: nil),
    ]

    static let playerColors: [String] = [
        "#E53935", "#1E88E5", "#43A047", "#FB8C00", "#8E24AA", "#00ACC1",
        "#F4C20D", "#D81B60", "#6D4C41", "#3949AB", "#7CB342", "#546E7A",
    ]

    static func colorHex(for playerId: String) -> String {
        if let index = players.firstIndex(where: { $0.id == playerId }) {
            return playerColors[index % playerColors.count]
        }
        var hash: UInt32 = 0
        for scalar in playerId.unicodeScalars {
            hash = hash &* 31 &+ scalar.value
        }
        return playerColors[Int(hash % UInt32(playerColors.count))]
    }
}

enum SubOutChoice: Equatable {
    case modal
    case direct

    static func from(benchCount: Int) -> SubOutChoice {
        benchCount > 0 ? .modal : .direct
    }
}

enum StatCategory: String, Equatable, CaseIterable {
    case attack
    case defense
    case receive
    case serve

    var title: String {
        switch self {
        case .attack: return "Attack"
        case .defense: return "Defense / Net"
        case .receive: return "Serve Receive"
        case .serve: return "Serving"
        }
    }

    var acronym: String {
        switch self {
        case .attack: return "ATK"
        case .defense: return "DEF"
        case .receive: return "SR"
        case .serve: return "SRV"
        }
    }

    var menuTitle: String {
        switch self {
        case .attack: return "Attack"
        case .defense: return "Defense / Net"
        case .receive: return "Serve Receive"
        case .serve: return "Serving"
        }
    }

    var options: [(stat: StatKey, label: String)] {
        switch self {
        case .attack:
            return [
                (.kills, "Kill"),
                (.inPlay, "In-Play"),
                (.assists, "Assist"),
                (.errors, "Error"),
            ]
        case .defense:
            return [
                (.digs, "Dig"),
                (.blocks, "+1 Block"),
                (.blockAssists, "+0.5 Block Assist"),
                (.blockErrors, "−1 Block Error"),
            ]
        case .receive:
            return [
                (.sr3, "3 – Perfect"),
                (.sr2, "2 – Good"),
                (.sr1, "1 – Poor"),
                (.sre, "SRE – Receive Error"),
            ]
        case .serve:
            return [
                (.serveInPlay, "Serve In"),
                (.aces, "Ace"),
                (.serveErrors, "Serve Error"),
            ]
        }
    }
}

struct PendingStatMenu: Equatable {
    var playerID: String
    var category: StatCategory
}
