import Foundation

enum RotationPosition: Int, Codable, CaseIterable {
    case one = 1, two, three, four, five, six

    var isBackRow: Bool { self == .one || self == .five || self == .six }
    var isFrontRow: Bool { self == .two || self == .three || self == .four }
    var isLiberoHold: Bool { self == .five || self == .six }
    var isServe: Bool { self == .one }
}

struct RotationState: Codable, Equatable {
    /// Starting-six player ids. Index 0 is position 1, the serving position.
    var order: [String]
    var liberoId: String?
    var liberoReplacedId: String?
    var liberoActive: Bool?

    static let empty = RotationState(order: [], liberoId: nil, liberoReplacedId: nil, liberoActive: false)

    var isLiberoActive: Bool { liberoActive == true }

    static func sanitized(_ raw: RotationState?, players: [Player]) -> RotationState {
        let known = Set(players.map(\.id))
        let liberoId = raw?.liberoId.flatMap { known.contains($0) ? $0 : nil }
        var liberoReplacedId = raw?.liberoReplacedId.flatMap { known.contains($0) ? $0 : nil }
        if liberoReplacedId == liberoId { liberoReplacedId = nil }

        let skipCoveringLibero = liberoId != nil && liberoReplacedId != nil
        let migratedOrder = (raw?.order ?? []).map { id -> String in
            if skipCoveringLibero, id == liberoId, let replaced = liberoReplacedId {
                return replaced
            }
            return id
        }
        let court = players.filter(\.onCourt).map(\.id).filter { !(skipCoveringLibero && $0 == liberoId) }
        var seen = Set<String>()
        var order: [String] = []
        for id in migratedOrder + court where known.contains(id) && !seen.contains(id) && !(skipCoveringLibero && id == liberoId) {
            seen.insert(id)
            order.append(id)
            if order.count >= 6 { break }
        }

        if let replaced = liberoReplacedId, !order.contains(replaced) {
            liberoReplacedId = nil
        }

        var liberoActive = raw?.liberoActive == true
        if raw?.liberoActive == nil, let liberoId, let replaced = liberoReplacedId {
            let liberoOnCourt = players.first { $0.id == liberoId }?.onCourt == true
            let replacedOnCourt = players.first { $0.id == replaced }?.onCourt == true
            liberoActive = liberoOnCourt && !replacedOnCourt
        }
        if liberoId == nil || liberoReplacedId == nil { liberoActive = false }
        if liberoActive, let replaced = liberoReplacedId, let index = order.firstIndex(of: replaced) {
            let pos = RotationPosition(rawValue: index + 1)
            if pos?.isLiberoHold != true { liberoActive = false }
        }

        return RotationState(
            order: order,
            liberoId: liberoId,
            liberoReplacedId: liberoReplacedId,
            liberoActive: liberoActive
        )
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
            return RotationState(order: state.order, liberoId: nil, liberoReplacedId: nil, liberoActive: false)
        }
        if state.liberoId == liberoId { return state }
        return RotationState(order: state.order, liberoId: liberoId, liberoReplacedId: nil, liberoActive: false)
    }

    static func startingSix(_ state: RotationState, players: [Player]) -> [Player] {
        let byId = Dictionary(uniqueKeysWithValues: players.map { ($0.id, $0) })
        return state.order.compactMap { byId[$0] }
    }

    static func syncStartingSix(_ state: RotationState, players: [Player]) -> [Player] {
        applyCourt(players, order: state.order)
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
            liberoReplacedId = inId == state.liberoId ? nil : inId
        }

        let rotation = RotationState.sanitized(
            RotationState(
                order: order,
                liberoId: state.liberoId,
                liberoReplacedId: liberoReplacedId,
                liberoActive: state.liberoActive
            ),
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
            RotationState(
                order: state.order,
                liberoId: state.liberoId,
                liberoReplacedId: liberoReplacedId,
                liberoActive: state.liberoActive
            ),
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
                liberoReplacedId: state.liberoReplacedId == playerId ? nil : state.liberoReplacedId,
                liberoActive: state.liberoId == playerId ? false : state.liberoActive
            ),
            players: remaining
        )
    }

    static func liberoTargetId(_ state: RotationState) -> String? {
        guard let liberoId = state.liberoId, !state.isLiberoActive else { return nil }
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
        guard state.liberoId != nil, !state.isLiberoActive else { return (state, players) }
        guard let target = targetId ?? liberoTargetId(state) else { return (state, players) }
        guard let pos = state.position(of: target), pos.isLiberoHold else { return (state, players) }
        var next = state
        next.liberoReplacedId = target
        next.liberoActive = true
        let rotation = RotationState.sanitized(next, players: players)
        return (rotation, syncStartingSix(rotation, players: players))
    }

    static func takeLiberoOut(
        state: RotationState,
        players: [Player]
    ) -> (rotation: RotationState, players: [Player]) {
        guard state.liberoId != nil, state.isLiberoActive else { return (state, players) }
        var next = state
        next.liberoActive = false
        let rotation = RotationState.sanitized(next, players: players)
        return (rotation, syncStartingSix(rotation, players: players))
    }

    static func rotateOnce(
        state: RotationState,
        players: [Player]
    ) -> (rotation: RotationState, players: [Player]) {
        guard state.order.count >= 2 else { return (state, players) }
        let order = Array(state.order.dropFirst()) + [state.order[0]]
        var rotated = RotationState.sanitized(
            RotationState(
                order: order,
                liberoId: state.liberoId,
                liberoReplacedId: state.liberoReplacedId,
                liberoActive: state.liberoActive
            ),
            players: players
        )
        rotated = applyLiberoRules(rotated)
        return (rotated, syncStartingSix(rotated, players: players))
    }

    static func sortedOnCourtIds(_ state: RotationState, players: [Player]) -> [String] {
        startingSix(state, players: players).map(\.id)
    }

    static func restoreStartingLineup(
        start: RotationState,
        players: [Player]
    ) -> (rotation: RotationState, players: [Player]) {
        let rotation = RotationState.sanitized(start, players: players)
        return (rotation, syncStartingSix(rotation, players: players))
    }

    private static func applyLiberoRules(_ state: RotationState) -> RotationState {
        var next = state
        guard next.liberoId != nil, let replaced = next.liberoReplacedId, let pos = next.position(of: replaced) else {
            next.liberoActive = false
            return next
        }
        next.liberoActive = pos.isLiberoHold
        return next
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
