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

            statGroup("Attack") {
                tap("Kill", .kills, line.kills)
                tap("Err", .errors, line.errors)
                tap("In-Play", .inPlay, line.inPlay)
                tap("Ast", .assists, line.assists)
            }
            statGroup("Defense / Net") {
                tap("Dig", .digs, line.digs)
                Button {
                    store.pendingBlockPlayerID = player.id
                } label: {
                    VStack(spacing: 2) {
                        Text("Blk \(StatCalculator.formatBlockDelta(line))")
                            .font(.caption.weight(.semibold))
                        Text("\(line.blocks)/\(line.blockAssists)/\(line.blockErrors)")
                            .font(.caption2.monospaced())
                            .foregroundStyle(ImpactTheme.secondaryText)
                    }
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .background(ImpactTheme.subtle)
                    .clipShape(RoundedRectangle(cornerRadius: 8))
                }
                .disabled(store.isMatchView)
                .accessibilityIdentifier("blk-\(player.id)")
            }
            statGroup("Serve Receive") {
                Button {
                    store.pendingReceivePlayerID = player.id
                } label: {
                    VStack(spacing: 2) {
                        Text("SR")
                            .font(.caption.weight(.semibold))
                        Text(StatCalculator.formatPassRating(line))
                            .font(.caption2.monospaced())
                            .foregroundStyle(ImpactTheme.secondaryText)
                    }
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .background(ImpactTheme.subtle)
                    .clipShape(RoundedRectangle(cornerRadius: 8))
                }
                .disabled(store.isMatchView)
                .accessibilityIdentifier("sr-\(player.id)")
                tap("SRE", .sre, line.sre)
            }
            statGroup("Serving") {
                tap("In", .serveInPlay, line.serveInPlay)
                tap("Ace", .aces, line.aces)
                tap("SE", .serveErrors, line.serveErrors)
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

    private func tap(_ label: String, _ stat: StatKey, _ count: Int) -> some View {
        Button {
            store.record(player: player, stat: stat)
        } label: {
            VStack(spacing: 2) {
                Text(label)
                    .font(.caption.weight(.semibold))
                Text("\(count)")
                    .font(.caption2.monospaced())
                    .foregroundStyle(ImpactTheme.secondaryText)
            }
            .frame(maxWidth: .infinity, minHeight: 44)
            .background(ImpactTheme.card)
            .clipShape(RoundedRectangle(cornerRadius: 8))
        }
        .disabled(store.isMatchView)
        .accessibilityIdentifier("stat-\(player.id)-\(stat.rawValue)")
        .accessibilityLabel("\(label) for \(player.name), \(count)")
    }

    private func statGroup(_ title: String, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title)
                .font(.caption2.weight(.semibold))
                .foregroundStyle(ImpactTheme.secondaryText)
            HStack(spacing: 6) {
                content()
            }
        }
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
