import SwiftUI

struct ImpactSummaryView: View {
    @Environment(MatchStore.self) private var store

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text(store.snapshot.activeView == .match
                         ? "Match totals across all sets for \(store.snapshot.matchLabel)."
                         : "Live \(store.snapshot.activeView.label) totals for \(store.snapshot.matchLabel).")
                        .font(.footnote)
                        .foregroundStyle(ImpactTheme.secondaryText)

                    metrics
                    boxScore
                    connections
                }
                .padding(16)
            }
            .background(ImpactTheme.page.ignoresSafeArea())
            .navigationTitle("Impact Stats")
            .accessibilityIdentifier("impactSummaryView")
        }
    }

    private var metrics: some View {
        let totals = store.viewTotals
        let attempts = StatCalculator.totalAttempts(totals)
        let hitPct = StatCalculator.formatHitPct(kills: totals.kills, errors: totals.errors, attempts: attempts)
        let receiveAttempts = StatCalculator.receiveAttempts(totals)
        let servePct = StatCalculator.formatServePct(aces: totals.aces, serveInPlay: totals.serveInPlay, serveErrors: totals.serveErrors)

        return VStack(spacing: 10) {
            metricCard(
                value: "\(totals.kills) (\(hitPct))",
                label: "Kills & Hit %",
                detail: "\(attempts) TA · \(totals.errors) E · \(totals.assists) Ast",
                id: "metricKills"
            )
            metricCard(
                value: "\(totals.digs) / \(StatCalculator.formatBlockDelta(totals))",
                label: "Digs / Blocks",
                detail: "\(StatCalculator.formatBlockTotal(totals)) tot · \(totals.blocks) BLK · \(totals.blockAssists) BA · \(totals.blockErrors) BE",
                id: "metricBlocks"
            )
            metricCard(
                value: StatCalculator.formatPassRating(totals),
                label: "Pass Rating",
                detail: totals.sr > 0
                    ? "\(receiveAttempts) att · \(totals.sre) SRE · \(totals.sr) unrated"
                    : "\(receiveAttempts) att · \(totals.sre) SRE",
                id: "metricPass"
            )
            metricCard(
                value: "\(totals.aces) / \(totals.serveErrors)",
                label: "Aces / Serve Err",
                detail: "\(totals.serveInPlay) In · Serve \(servePct)",
                id: "metricServe"
            )
        }
    }

    private func metricCard(value: String, label: String, detail: String, id: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(value)
                .font(.title2.weight(.heavy).monospaced())
            Text(label)
                .font(.subheadline.weight(.semibold))
            Text(detail)
                .font(.caption)
                .foregroundStyle(ImpactTheme.secondaryText)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(ImpactTheme.card)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .accessibilityIdentifier(id)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(label) \(value). \(detail)")
    }

    private var boxScore: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Box Score — \(store.snapshot.activeView.label)")
                .font(.headline)
            ScrollView(.horizontal, showsIndicators: true) {
                VStack(alignment: .leading, spacing: 0) {
                    boxHeader
                    ForEach(store.snapshot.players) { player in
                        boxRow(player: player, line: store.line(for: player.id), bench: !player.onCourt)
                    }
                    boxRow(player: nil, line: store.viewTotals, bench: false)
                }
            }
            .background(ImpactTheme.card)
            .clipShape(RoundedRectangle(cornerRadius: 12))
            .accessibilityIdentifier("boxScore")
        }
    }

    private var boxHeader: some View {
        HStack(spacing: 0) {
            ForEach(boxColumns, id: \.self) { column in
                Text(column)
                    .font(.caption2.weight(.bold))
                    .frame(width: columnWidth(column), alignment: column == "Player" || column == "#" ? .leading : .trailing)
                    .padding(.vertical, 8)
                    .padding(.horizontal, 4)
            }
        }
        .background(ImpactTheme.subtle)
    }

    private func boxRow(player: Player?, line: StatLine, bench: Bool) -> some View {
        let attempts = StatCalculator.totalAttempts(line)
        let values: [String] = [
            player?.number.isEmpty == false ? "#\(player!.number)" : (player == nil ? "" : "-"),
            player == nil ? "Team Total" : (bench ? "\(player!.name) (Bench)" : player!.name),
            "\(line.kills)",
            "\(line.errors)",
            "\(attempts)",
            StatCalculator.formatHitPct(kills: line.kills, errors: line.errors, attempts: attempts),
            "\(line.assists)",
            "\(line.digs)",
            "\(line.blocks)",
            "\(line.blockAssists)",
            "\(line.blockErrors)",
            StatCalculator.formatBlockTotal(line),
            StatCalculator.formatBlockDelta(line),
            "\(line.sr3)",
            "\(line.sr2)",
            "\(line.sr1)",
            "\(line.sre)",
            "\(StatCalculator.receiveAttempts(line))",
            StatCalculator.formatPassRating(line),
            "\(line.serveInPlay)",
            "\(line.aces)",
            "\(line.serveErrors)",
            StatCalculator.formatServePct(aces: line.aces, serveInPlay: line.serveInPlay, serveErrors: line.serveErrors),
        ]
        return HStack(spacing: 0) {
            ForEach(Array(values.enumerated()), id: \.offset) { index, value in
                Text(value)
                    .font(.caption.monospaced())
                    .fontWeight(player == nil ? .bold : .regular)
                    .frame(width: columnWidth(boxColumns[index]), alignment: index <= 1 ? .leading : .trailing)
                    .padding(.vertical, 6)
                    .padding(.horizontal, 4)
            }
        }
        .background(player == nil ? ImpactTheme.subtle : ImpactTheme.card)
    }

    private var boxColumns: [String] {
        ["#", "Player", "K", "E", "TA", "Hit %", "Ast", "Dig", "BLK", "BA", "BE", "BLK Tot", "BLK +/-", "SR3", "SR2", "SR1", "SRE", "Rec Att", "Pass Rtg", "In", "Ace", "SE", "Srv %"]
    }

    private func columnWidth(_ column: String) -> CGFloat {
        switch column {
        case "Player": return 150
        case "#": return 40
        case "Hit %", "Pass Rtg", "BLK Tot", "BLK +/-", "Rec Att", "Srv %": return 58
        default: return 40
        }
    }

    private var connections: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Setter → Hitter — \(store.snapshot.activeView.label)")
                .font(.headline)
            Text("An Assist logged immediately before a different player's Kill in the same set counts as one connection.")
                .font(.caption)
                .foregroundStyle(ImpactTheme.secondaryText)
            if store.connections.isEmpty {
                Text("Log an Assist right before a Kill to pair Setter → Hitter automatically.")
                    .font(.subheadline)
                    .foregroundStyle(ImpactTheme.secondaryText)
            } else {
                ForEach(store.connections, id: \.self) { item in
                    let from = store.snapshot.players.first { $0.id == item.fromId }?.compactLabel ?? item.fromId
                    let to = store.snapshot.players.first { $0.id == item.toId }?.compactLabel ?? item.toId
                    Text("\(from) → \(to) · \(item.count)")
                        .font(.subheadline.weight(.semibold))
                }
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(ImpactTheme.card)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .accessibilityIdentifier("connectionsList")
    }
}
