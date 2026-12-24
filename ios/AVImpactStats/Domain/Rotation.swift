import Foundation

enum RotationPosition: Int, Codable, CaseIterable {
    case one = 1, two, three, four, five, six

    var isBackRow: Bool { self == .one || self == .five || self == .six }
    var isFrontRow: Bool { self == .two || self == .three || self == .four }
    var isLiberoHold: Bool { self == .five || self == .six }
    var isServe: Bool { self == .one }
}

struct RotationState: Codable, Equatable {
    /// On-court player ids. Index 0 is position 1, the serving position.
    var order: [String]
    var liberoId: String?
    var liberoReplacedId: String?

    static let empty = RotationState(order: [], liberoId: nil, liberoReplacedId: nil)

    static func sanitized(_ raw: RotationState?, players: [Player]) -> RotationState {
        let known = Set(players.map(\.id))
        let court = players.filter(\.onCourt).map(\.id)
        let courtSet = Set(court)
        var seen = Set<String>()
        var order: [String] = []
        for id in raw?.order ?? [] where courtSet.contains(id) && !seen.contains(id) {
            seen.insert(id)
            order.append(id)
        }
        for id in court where !seen.contains(id) {
            order.append(id)
        }

        let liberoId = raw?.liberoId.flatMap { known.contains($0) ? $0 : nil }
        var liberoReplacedId = raw?.liberoReplacedId.flatMap { known.contains($0) ? $0 : nil }
        if liberoReplacedId == liberoId { liberoReplacedId = nil }
        if let liberoId, courtSet.contains(liberoId), let replaced = liberoReplacedId, courtSet.contains(replaced) {
            liberoReplacedId = nil
        }
        if let liberoId, !courtSet.contains(liberoId), let replaced = liberoReplacedId, !courtSet.contains(replaced) {
            liberoReplacedId = nil
        }
        return RotationState(order: order, liberoId: liberoId, liberoReplacedId: liberoReplacedId)
    }

    func position(of playerId: String) -> RotationPosition? {
        guard let index = order.firstIndex(of: playerId), index < 6 else { return nil }
        return RotationPosition(rawValue: index + 1)
    }

    func playerId(at position: RotationPosition) -> String? {
        let index = position.rawValue - 1
        guard order.indices.contains(index) else { return nil }
        return order[index]
    }

    var servingPlayerId: String? { order.first }
}

enum RotationLogic {
    static func setPlayerPosition(_ state: RotationState, playerId: String, position: RotationPosition) -> RotationState {
        guard let from = state.order.firstIndex(of: playerId) else { return state }
        let to = position.rawValue - 1
        guard state.order.indices.contains(to), from != to else { return state }
        var next = state
        next.order.swapAt(from, to)
        return next
    }

    static func cyclePlayerPosition(_ state: RotationState, playerId: String) -> RotationState {
        guard let current = state.position(of: playerId), !state.order.isEmpty else { return state }
        let nextValue = (current.rawValue % state.order.count) + 1
        guard let next = RotationPosition(rawValue: nextValue) else { return state }
        return setPlayerPosition(state, playerId: playerId, position: next)
    }

    static func designateLibero(_ state: RotationState, liberoId: String?) -> RotationState {
        guard let liberoId else {
            return RotationState(order: state.order, liberoId: nil, liberoReplacedId: nil)
        }
        if state.liberoId == liberoId { return state }
        return RotationState(order: state.order, liberoId: liberoId, liberoReplacedId: nil)
    }

    static func replace(
        state: RotationState,
        players: [Player],
        outId: String,
        inId: String
    ) -> (rotation: RotationState, players: [Player]) {
        var nextPlayers = players.map { player -> Player in
            var next = player
            if player.id == outId { next.onCourt = false }
            if player.id == inId { next.onCourt = true }
            return next
        }
        var order = state.order
        if let slot = order.firstIndex(of: outId) {
            order[slot] = inId
        } else if !order.contains(inId) {
            order.append(inId)
        }
        var seen = Set<String>()
        order = order.filter { seen.insert($0).inserted }

        var liberoReplacedId = state.liberoReplacedId
        if let liberoId = state.liberoId, inId == liberoId {
            liberoReplacedId = outId
        } else if outId == state.liberoReplacedId {
            liberoReplacedId = nil
        }

        let rotation = RotationState.sanitized(
            RotationState(order: order, liberoId: state.liberoId, liberoReplacedId: liberoReplacedId),
            players: nextPlayers
        )
        nextPlayers = applyCourt(nextPlayers, order: rotation.order)
        return (rotation, nextPlayers)
    }

    static func moveCourtStatus(
        state: RotationState,
        players: [Player],
        playerId: String,
        toCourt: Bool
    ) -> (rotation: RotationState, players: [Player]) {
        var nextPlayers = players.map { player -> Player in
            guard player.id == playerId else { return player }
            var next = player
            next.onCourt = toCourt
            return next
        }
        var liberoReplacedId = state.liberoReplacedId
        if toCourt, playerId == state.liberoReplacedId, let liberoId = state.liberoId, state.order.contains(liberoId) {
            liberoReplacedId = nil
        }
        let rotation = RotationState.sanitized(
            RotationState(order: state.order, liberoId: state.liberoId, liberoReplacedId: liberoReplacedId),
            players: nextPlayers
        )
        nextPlayers = applyCourt(nextPlayers, order: rotation.order)
        return (rotation, nextPlayers)
    }

    static func removePlayer(_ state: RotationState, players: [Player], playerId: String) -> RotationState {
        let remaining = players.filter { $0.id != playerId }
        return RotationState.sanitized(
            RotationState(
                order: state.order.filter { $0 != playerId },
                liberoId: state.liberoId == playerId ? nil : state.liberoId,
                liberoReplacedId: state.liberoReplacedId == playerId ? nil : state.liberoReplacedId
            ),
            players: remaining
        )
    }

    static func liberoTargetId(_ state: RotationState) -> String? {
        guard let liberoId = state.liberoId, !state.order.contains(liberoId) else { return nil }
        if let replaced = state.liberoReplacedId, let pos = state.position(of: replaced), pos.isLiberoHold {
            return replaced
        }
        for position in [RotationPosition.five, .six] {
            if let id = state.playerId(at: position), id != liberoId {
                return id
            }
        }
        return nil
    }

    static func bringLiberoIn(
        state: RotationState,
        players: [Player],
        targetId: String? = nil
    ) -> (rotation: RotationState, players: [Player]) {
        guard let liberoId = state.liberoId,
              let libero = players.first(where: { $0.id == liberoId }),
              !libero.onCourt
        else { return (state, players) }
        guard let target = targetId ?? liberoTargetId(state) else { return (state, players) }
        guard let pos = state.position(of: target), pos.isLiberoHold else { return (state, players) }
        var primed = state
        primed.liberoReplacedId = target
        return replace(state: primed, players: players, outId: target, inId: liberoId)
    }

    static func takeLiberoOut(
        state: RotationState,
        players: [Player]
    ) -> (rotation: RotationState, players: [Player]) {
        guard let liberoId = state.liberoId,
              let replacedId = state.liberoReplacedId,
              state.order.contains(liberoId),
              let replaced = players.first(where: { $0.id == replacedId }),
              !replaced.onCourt
        else { return (state, players) }
        return replace(state: state, players: players, outId: liberoId, inId: replacedId)
    }

    static func rotateOnce(
        state: RotationState,
        players: [Player]
    ) -> (rotation: RotationState, players: [Player]) {
        guard state.order.count >= 2 else { return (state, players) }
        let order = Array(state.order.dropFirst()) + [state.order[0]]
        let rotated = RotationState.sanitized(
            RotationState(order: order, liberoId: state.liberoId, liberoReplacedId: state.liberoReplacedId),
            players: players
        )
        return applyLiberoRules(rotated, players: applyCourt(players, order: rotated.order))
    }

    static func sortedOnCourtIds(_ state: RotationState, players: [Player]) -> [String] {
        let court = players.filter(\.onCourt).map(\.id)
        var ordered = state.order.filter { court.contains($0) }
        for id in court where !ordered.contains(id) {
            ordered.append(id)
        }
        return ordered
    }

    private static func applyLiberoRules(
        _ state: RotationState,
        players: [Player]
    ) -> (rotation: RotationState, players: [Player]) {
        guard let liberoId = state.liberoId else { return (state, players) }
        if let pos = state.position(of: liberoId), pos.isServe || pos.isFrontRow {
            if state.liberoReplacedId != nil {
                return takeLiberoOut(state: state, players: players)
            }
            return (state, players)
        }
        if !state.order.contains(liberoId),
           let replaced = state.liberoReplacedId,
           let pos = state.position(of: replaced),
           pos.isLiberoHold {
            return bringLiberoIn(state: state, players: players, targetId: replaced)
        }
        return (state, players)
    }

    private static func applyCourt(_ players: [Player], order: [String]) -> [Player] {
        let onCourt = Set(order)
        return players.map { player in
            var next = player
            next.onCourt = onCourt.contains(player.id)
            return next
        }
    }
}
