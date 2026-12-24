import SwiftUI

struct PlayerStatCard: View {
    @Environment(MatchStore.self) private var store
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    let player: Player
    private var compact: Bool { verticalSizeClass == .compact }

    var body: some View {
        let line = store.line(for: player.id)
        let attempts = StatCalculator.totalAttempts(line)
        let pct = StatCalculator.formatHitPct(kills: line.kills, errors: line.errors, attempts: attempts)
        let tone = StatCalculator.hitPctTone(kills: line.kills, errors: line.errors, attempts: attempts)

        let position = store.rotation.position(of: player.id)
        let coveredByLibero = store.rotation.isLiberoActive && store.rotation.liberoReplacedId == player.id

        VStack(alignment: .leading, spacing: compact ? 0 : 6) {
            HStack(spacing: 6) {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 4) {
                        if let position {
                            Button {
                                store.cycleCourtPosition(playerID: player.id)
                            } label: {
                                Text("\(position.rawValue)")
                                    .font(.caption2.weight(.heavy))
                                    .frame(width: 18, height: 18)
                                    .background(position.isServe ? Color(hex: "#5B21B6") : Color(hex: "#0F172A"))
                                    .foregroundStyle(.white)
                                    .clipShape(Circle())
                            }
                            .buttonStyle(.plain)
                            .accessibilityIdentifier("rotationPos-\(player.id)")
                            .accessibilityLabel("\(player.shortCourtName) position \(position.rawValue)\(position.isServe ? ", serving" : "")")
                        }
                        Text(player.number.isEmpty ? player.shortCourtName : "#\(player.number) \(player.shortCourtName)")
                            .font(.caption.weight(.semibold))
                            .lineLimit(1)
                            .minimumScaleFactor(0.65)
                    }
                    if !player.shownPositionCode.isEmpty {
                        Text(player.shownPositionCode)
                            .font(.system(size: 9, weight: .heavy))
                            .foregroundStyle(ImpactTheme.secondaryText)
                            .accessibilityIdentifier("courtPositionCode-\(player.id)")
                    }
                    if coveredByLibero && !compact {
                        Text("libero covering")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(Color(hex: "#0F766E"))
                    }
                    if !compact {
                        Text(pct)
                            .font(.caption2.monospaced())
                            .foregroundStyle(toneColor(tone))
                            .accessibilityIdentifier("hitPct-\(player.id)")
                    }
                }
                .frame(minWidth: compact ? 78 : 86, alignment: .leading)
                categoryMenu(.attack, summary: "\(line.kills)")
                categoryMenu(.defense, summary: "\(line.digs)")
                categoryMenu(.receive, summary: StatCalculator.formatPassRating(line))
                categoryMenu(.serve, summary: "\(line.aces)")
                Button("Sub") {
                    store.handleSubOut(playerID: player.id)
                }
                .font(.caption2.weight(.bold))
                .buttonStyle(.bordered)
                .tint(ImpactTheme.primary)
                .accessibilityIdentifier("subOut-\(player.id)")
                .accessibilityLabel("Sub Out")
            }
        }
        .padding(.horizontal, 6)
        .padding(.vertical, compact ? 1 : 3)
        .background(Color(hex: RosterDefaults.colorHex(for: player.id)).opacity(0.12))
        .overlay(alignment: .leading) {
            Rectangle()
                .fill(Color(hex: RosterDefaults.colorHex(for: player.id)))
                .frame(width: 6)
        }
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .accessibilityIdentifier("playerCard-\(player.id)")
    }

    private func categoryMenu(_ category: StatCategory, summary: String) -> some View {
        Button {
            store.openStatMenu(playerID: player.id, category: category)
        } label: {
            VStack(spacing: 1) {
                Text(category.acronym)
                    .font(.caption2.weight(.heavy))
                    .foregroundStyle(ImpactTheme.text)
                Text(summary)
                    .font(.caption2.monospaced())
                    .foregroundStyle(ImpactTheme.secondaryText)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
            }
            .frame(width: compact ? 34 : 40, height: compact ? 22 : 32)
            .background(ImpactTheme.card)
            .clipShape(RoundedRectangle(cornerRadius: 8))
        }
        .disabled(store.isMatchView)
        .accessibilityIdentifier("category-\(player.id)-\(category.rawValue)")
        .accessibilityLabel("\(category.title) for \(player.name)")
        .accessibilityHint("Opens the \(category.title) stats")
    }

    private func toneColor(_ tone: HitPctTone?) -> Color {
        switch tone {
        case .success: return ImpactTheme.success
        case .danger: return ImpactTheme.danger
        case nil: return ImpactTheme.secondaryText
        }
    }
}

struct LiberoStatCard: View {
    @Environment(MatchStore.self) private var store
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    let player: Player
    private var compact: Bool { verticalSizeClass == .compact }

    var body: some View {
        let line = store.line(for: player.id)
        let attempts = StatCalculator.totalAttempts(line)
        let pct = StatCalculator.formatHitPct(kills: line.kills, errors: line.errors, attempts: attempts)
        let replaced = store.snapshot.players.first { $0.id == store.rotation.liberoReplacedId }
        let covering = store.rotation.isLiberoActive

        VStack(alignment: .leading, spacing: 2) {
            if !compact {
                Text("Libero")
                    .font(.caption2.weight(.heavy))
                    .foregroundStyle(Color(hex: "#0F766E"))
            }
            HStack(spacing: 6) {
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 4) {
                        Text("L")
                            .font(.caption2.weight(.black))
                            .padding(.horizontal, 4)
                            .padding(.vertical, 1)
                            .background(Color(hex: "#0F766E"))
                            .foregroundStyle(.white)
                            .clipShape(RoundedRectangle(cornerRadius: 4))
                            .accessibilityIdentifier("liberoBadge-\(player.id)")
                            .accessibilityLabel("Libero")
                        Text(player.number.isEmpty ? player.shortCourtName : "#\(player.number) \(player.shortCourtName)")
                            .font(.caption.weight(.semibold))
                            .lineLimit(1)
                            .minimumScaleFactor(0.65)
                        if compact, covering, let replaced {
                            Text("for \(replaced.shortCourtName)")
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(Color(hex: "#0F766E"))
                                .lineLimit(1)
                        }
                    }
                    if !player.shownPositionCode.isEmpty {
                        Text(player.shownPositionCode)
                            .font(.system(size: 9, weight: .heavy))
                            .foregroundStyle(ImpactTheme.secondaryText)
                            .accessibilityIdentifier("courtPositionCode-\(player.id)")
                    }
                    if !compact {
                    Text(
                        covering && replaced != nil
                            ? "for \(replaced!.shortCourtName)"
                            : replaced != nil
                                ? "covers \(replaced!.shortCourtName)"
                                : covering ? "in play" : "on bench"
                    )
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(Color(hex: "#0F766E"))
                    }
                    if !compact {
                        Text(pct)
                            .font(.caption2.monospaced())
                            .foregroundStyle(ImpactTheme.secondaryText)
                    }
                }
                .frame(minWidth: compact ? 78 : 86, alignment: .leading)
                categoryMenu(.attack, summary: "\(line.kills)")
                categoryMenu(.defense, summary: "\(line.digs)")
                categoryMenu(.receive, summary: StatCalculator.formatPassRating(line))
                categoryMenu(.serve, summary: "\(line.aces)")
            }
        }
        .padding(.horizontal, 6)
        .padding(.vertical, compact ? 1 : 3)
        .background(Color(hex: "#0F766E").opacity(0.10))
        .overlay(
            RoundedRectangle(cornerRadius: 12)
                .stroke(Color(hex: "#0F766E"), style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
        )
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .accessibilityIdentifier("liberoCard-\(player.id)")
    }

    private func categoryMenu(_ category: StatCategory, summary: String) -> some View {
        Button {
            store.openStatMenu(playerID: player.id, category: category)
        } label: {
            VStack(spacing: 1) {
                Text(category.acronym)
                    .font(.caption2.weight(.heavy))
                    .foregroundStyle(ImpactTheme.text)
                Text(summary)
                    .font(.caption2.monospaced())
                    .foregroundStyle(ImpactTheme.secondaryText)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
            }
            .frame(width: compact ? 34 : 40, height: compact ? 22 : 32)
            .background(ImpactTheme.card)
            .clipShape(RoundedRectangle(cornerRadius: 8))
        }
        .disabled(store.isMatchView)
        .accessibilityIdentifier("category-\(player.id)-\(category.rawValue)")
        .accessibilityLabel("\(category.title) for \(player.name)")
    }
}

struct BenchPlayerRow: View {
    @Environment(MatchStore.self) private var store
    let player: Player

    var body: some View {
        let line = store.line(for: player.id)
        let attempts = StatCalculator.totalAttempts(line)
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                VStack(alignment: .leading, spacing: 1) {
                    Text(player.tag)
                        .font(.subheadline.weight(.semibold))
                    if !player.shownPositionCode.isEmpty {
                        Text(player.shownPositionCode)
                            .font(.system(size: 9, weight: .heavy))
                            .foregroundStyle(ImpactTheme.secondaryText)
                    }
                }
                if store.rotation.liberoId == player.id {
                    Text("L")
                        .font(.caption2.weight(.black))
                        .padding(.horizontal, 4)
                        .padding(.vertical, 1)
                        .background(Color(hex: "#0F766E"))
                        .foregroundStyle(.white)
                        .clipShape(RoundedRectangle(cornerRadius: 4))
                        .accessibilityIdentifier("liberoBadge-\(player.id)")
                }
                Spacer()
                Button(store.courtIsFull ? "Sub In" : "Move In") {
                    if store.courtIsFull {
                        store.handleSubOut(playerID: store.onCourtPlayers.first?.id ?? player.id)
                    } else {
                        store.movePlayer(player.id, toCourt: true)
                    }
                }
                .font(.caption.weight(.bold))
                .buttonStyle(.bordered)
                .accessibilityIdentifier("benchAction-\(player.id)")
            }
            Text("K:\(line.kills) E:\(line.errors) TA:\(attempts) · Ast:\(line.assists) · D:\(line.digs) B:\(StatCalculator.formatBlockDelta(line)) · Pass:\(StatCalculator.formatPassRating(line)) · Ace:\(line.aces)")
                .font(.caption.monospaced())
                .foregroundStyle(ImpactTheme.secondaryText)
        }
        .padding(12)
        .background(ImpactTheme.card)
        .overlay(alignment: .leading) {
            Rectangle()
                .fill(Color(hex: RosterDefaults.colorHex(for: player.id)))
                .frame(width: 6)
        }
        .clipShape(RoundedRectangle(cornerRadius: 12))
    }
}
