import SwiftUI

struct PlayerStatCard: View {
    @Environment(MatchStore.self) private var store
    let player: Player

    var body: some View {
        let line = store.line(for: player.id)
        let attempts = StatCalculator.totalAttempts(line)
        let pct = StatCalculator.formatHitPct(kills: line.kills, errors: line.errors, attempts: attempts)
        let tone = StatCalculator.hitPctTone(kills: line.kills, errors: line.errors, attempts: attempts)

        VStack(alignment: .leading, spacing: 8) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(player.tag)
                        .font(.subheadline.weight(.semibold))
                    Text("Hit \(pct) · \(attempts) TA")
                        .font(.caption.monospaced())
                        .foregroundStyle(toneColor(tone))
                        .accessibilityIdentifier("hitPct-\(player.id)")
                }
                Spacer()
                Button("Sub Out") {
                    store.handleSubOut(playerID: player.id)
                }
                .font(.caption.weight(.bold))
                .buttonStyle(.bordered)
                .tint(ImpactTheme.primary)
                .accessibilityIdentifier("subOut-\(player.id)")
            }

            HStack(spacing: 6) {
                categoryMenu(.attack, summary: "K \(line.kills) · E \(line.errors) · IP \(line.inPlay) · A \(line.assists)")
                categoryMenu(.defense, summary: "D \(line.digs) · Blk \(StatCalculator.formatBlockDelta(line))")
            }
            HStack(spacing: 6) {
                categoryMenu(.receive, summary: "Pass \(StatCalculator.formatPassRating(line)) · SRE \(line.sre)")
                categoryMenu(.serve, summary: "In \(line.serveInPlay) · Ace \(line.aces) · SE \(line.serveErrors)")
            }
        }
        .padding(12)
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
            HStack(spacing: 6) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(category.title)
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(ImpactTheme.text)
                    Text(summary)
                        .font(.caption2.monospaced())
                        .foregroundStyle(ImpactTheme.secondaryText)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                }
                Spacer(minLength: 4)
                Image(systemName: "chevron.down")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(ImpactTheme.primary)
            }
            .padding(.horizontal, 10)
            .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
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

struct BenchPlayerRow: View {
    @Environment(MatchStore.self) private var store
    let player: Player

    var body: some View {
        let line = store.line(for: player.id)
        let attempts = StatCalculator.totalAttempts(line)
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(player.tag)
                    .font(.subheadline.weight(.semibold))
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
