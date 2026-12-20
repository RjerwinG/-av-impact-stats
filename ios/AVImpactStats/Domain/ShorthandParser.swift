import Foundation

struct ShorthandHit: Equatable {
    var player: Player
    var stat: StatKey
}

enum ShorthandParseResult: Equatable {
    case hits([ShorthandHit])
    case needsReceiveRating(Player)
    case needsBlockChoice(Player)
    case unrecognized(String)
}

enum ShorthandParser {
    private static let nicknames: [String: [String]] = [
        "p1": ["mikey", "mikaela", "rae", "garcia"],
        "p2": ["samya", "samaya", "ritchie"],
        "p3": ["khloe", "chloe", "kloe", "cloe", "chloey"],
        "p4": ["bailey", "lewis"],
        "p5": ["brenna", "mcbryde"],
        "p6": ["aubrey", "haubruge"],
        "p8": ["leila", "parkhurst"],
        "p10": ["carine", "karen", "karin", "caryn", "corine"],
        "p21": ["madison", "maddie", "rothgery"],
        "p22": ["kaci", "burton"],
        "p77": ["natalia", "serrano"],
    ]

    private static let statPhrases: [(tokens: [String], stat: StatKey)] = [
        (["block", "assist"], .blockAssists),
        (["block", "assists"], .blockAssists),
        (["blocked", "assist"], .blockAssists),
        (["half", "block"], .blockAssists),
        (["block", "half"], .blockAssists),
        (["block", "error"], .blockErrors),
        (["block", "err"], .blockErrors),
        (["attack", "error"], .errors),
        (["attack", "err"], .errors),
        (["serve", "receive", "error"], .sre),
        (["serve", "receive", "3"], .sr3),
        (["serve", "receive", "2"], .sr2),
        (["serve", "receive", "1"], .sr1),
        (["serve", "receive", "0"], .sre),
        (["receive", "error"], .sre),
        (["receive", "3"], .sr3),
        (["receive", "2"], .sr2),
        (["receive", "1"], .sr1),
        (["receive", "0"], .sre),
        (["pass", "3"], .sr3),
        (["pass", "2"], .sr2),
        (["pass", "1"], .sr1),
        (["pass", "0"], .sre),
        (["serve", "in"], .serveInPlay),
        (["serve", "error"], .serveErrors),
        (["in", "play"], .inPlay),
        (["kill"], .kills),
        (["kills"], .kills),
        (["k"], .kills),
        (["err"], .errors),
        (["error"], .errors),
        (["e"], .errors),
        (["ae"], .errors),
        (["inplay"], .inPlay),
        (["ip"], .inPlay),
        (["assist"], .assists),
        (["assists"], .assists),
        (["ast"], .assists),
        (["a"], .assists),
        (["dig"], .digs),
        (["digs"], .digs),
        (["d"], .digs),
        (["block"], .blocks),
        (["blocks"], .blocks),
        (["blk"], .blocks),
        (["b"], .blocks),
        (["ba"], .blockAssists),
        (["be"], .blockErrors),
        (["sr3"], .sr3),
        (["sr2"], .sr2),
        (["sr1"], .sr1),
        (["sre"], .sre),
        (["sr0"], .sre),
        (["ace"], .aces),
        (["aces"], .aces),
        (["in"], .serveInPlay),
        (["se"], .serveErrors),
        (["srverr"], .serveErrors),
    ]

    static func parse(_ raw: String, players: [Player]) -> ShorthandParseResult {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return .unrecognized(raw) }

        let words = tokenize(trimmed)
        if words.isEmpty { return .unrecognized(raw) }

        if let combo = parseAssistKill(words, players: players) {
            return .hits(combo)
        }

        var hits: [ShorthandHit] = []
        var index = 0
        var pendingPlayer: Player?
        var pendingStat: StatKey?

        while index < words.count {
            if let (stat, consumed) = matchStat(words, at: index) {
                if stat == .sr {
                    if let player = pendingPlayer {
                        return .needsReceiveRating(player)
                    }
                    pendingStat = .sr
                    index += consumed
                    continue
                }
                if let player = pendingPlayer {
                    hits.append(ShorthandHit(player: player, stat: stat))
                    pendingPlayer = nil
                    pendingStat = nil
                } else {
                    pendingStat = stat
                }
                index += consumed
                continue
            }

            if let player = matchPlayer(words[index], players: players) {
                if let stat = pendingStat {
                    if stat == .sr {
                        return .needsReceiveRating(player)
                    }
                    hits.append(ShorthandHit(player: player, stat: stat))
                    pendingStat = nil
                    pendingPlayer = nil
                } else {
                    pendingPlayer = player
                }
                index += 1
                continue
            }

            return .unrecognized(raw)
        }

        if let player = pendingPlayer, pendingStat == nil {
            return .unrecognized(raw)
        }
        if pendingStat == .sr, let player = pendingPlayer {
            return .needsReceiveRating(player)
        }
        if pendingStat == .blocks, hits.isEmpty, pendingPlayer == nil {
            return .unrecognized(raw)
        }
        if let player = pendingPlayer, hits.isEmpty {
            return .unrecognized("\(player.compactLabel) needs a stat, like K, D, B, SR3, or Ace")
        }
        if hits.isEmpty {
            return .unrecognized(raw)
        }
        return .hits(hits)
    }

    static func tokenize(_ raw: String) -> [String] {
        let folded = raw
            .folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current)
            .replacingOccurrences(of: "’", with: "")
            .replacingOccurrences(of: "'", with: "")
            .replacingOccurrences(of: "#", with: " ")
            .replacingOccurrences(of: "+", with: " ")
            .replacingOccurrences(of: "−", with: " ")
            .replacingOccurrences(of: "-", with: " ")
        let rawTokens = folded
            .split { !$0.isLetter && !$0.isNumber }
            .map { String($0).lowercased() }
            .filter { !$0.isEmpty && $0 != "number" }

        return rawTokens.flatMap(splitJerseyStat).map(normalizeRatingWord)
    }

    private static let ratingWords: [String: String] = [
        "zero": "0", "one": "1", "two": "2", "three": "3",
        "won": "1", "to": "2", "too": "2",
    ]

    private static func normalizeRatingWord(_ token: String) -> String {
        ratingWords[token] ?? token
    }

    private static let gluedStatCodes: Set<String> = [
        "sr3", "sr2", "sr1", "sr0", "sre", "blk", "ast",
    ]

    private static func splitJerseyStat(_ token: String) -> [String] {
        if gluedStatCodes.contains(token) { return [token] }
        var parts: [String] = []
        var current = ""
        var currentIsNumber: Bool?
        for character in token {
            let isNumber = character.isNumber
            if let currentIsNumber, currentIsNumber != isNumber, !current.isEmpty {
                parts.append(current)
                current = String(character)
            } else {
                current.append(character)
            }
            currentIsNumber = isNumber
        }
        if !current.isEmpty { parts.append(current) }
        return parts
    }

    private static func parseAssistKill(_ words: [String], players: [Player]) -> [ShorthandHit]? {
        let last = words.last ?? ""
        guard last == "k" || last == "kill" || last == "kills" else { return nil }
        let core = words.dropLast()
        let names = core.filter { $0 != "2" && $0 != "to" && $0 != "too" }
        guard names.count == 2,
              let passer = matchPlayer(names[0], players: players),
              let hitter = matchPlayer(names[1], players: players),
              passer.id != hitter.id
        else { return nil }
        return [
            ShorthandHit(player: passer, stat: .assists),
            ShorthandHit(player: hitter, stat: .kills),
        ]
    }

    private static func matchStat(_ words: [String], at index: Int) -> (StatKey, Int)? {
        for phrase in statPhrases {
            let end = index + phrase.tokens.count
            guard end <= words.count else { continue }
            if Array(words[index..<end]) == phrase.tokens {
                return (phrase.stat, phrase.tokens.count)
            }
        }
        if words[index] == "sr" || words[index] == "receive" || words[index] == "pass" {
            return (.sr, 1)
        }
        return nil
    }

    static func matchPlayer(_ token: String, players: [Player]) -> Player? {
        let cleaned = token.replacingOccurrences(of: "#", with: "")
        if let byNumber = players.first(where: { $0.number == cleaned }) {
            return byNumber
        }
        let aliases = players.compactMap { player -> (Player, [String])? in
            (player, aliases(for: player))
        }
        let exact = aliases.filter { $0.1.contains(cleaned) }
        if exact.count == 1 { return exact[0].0 }
        if exact.count > 1 { return nil }
        return nil
    }

    private static func aliases(for player: Player) -> [String] {
        var tokens = player.name
            .folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .current)
            .replacingOccurrences(of: "’", with: "")
            .replacingOccurrences(of: "'", with: "")
            .lowercased()
            .split { !$0.isLetter && !$0.isNumber }
            .map(String.init)
            .filter { $0.count >= 2 }
        tokens.append(contentsOf: nicknames[player.id] ?? [])
        if !player.number.isEmpty { tokens.append(player.number) }
        return Array(Set(tokens))
    }
}
