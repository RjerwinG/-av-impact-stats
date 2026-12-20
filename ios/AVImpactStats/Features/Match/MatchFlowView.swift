import SwiftUI

struct MatchFlowView: View {
    @Environment(MatchStore.self) private var store

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    header
                    ScoreboardView()
                    setPicker
                    shorthandBar
                    impactStrip
                    courtSection
                    benchSection
                }
                .padding(16)
                .padding(.bottom, 72)
            }
            .background(ImpactTheme.page.ignoresSafeArea())
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 0) {
                        Text("Impact Stats")
                            .font(.headline)
                        Text(store.snapshot.clubName)
                            .font(.caption)
                            .foregroundStyle(ImpactTheme.secondaryText)
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button(store.isMatchView ? "Reset Match" : "Reset \(store.snapshot.activeView.label)") {
                        store.resetCurrentView()
                    }
                    .font(.caption.weight(.semibold))
                    .accessibilityIdentifier("resetButton")
                }
            }
        }
        .accessibilityIdentifier("matchFlowView")
    }

    private var header: some View {
        Text(
            store.isMatchView
                ? "Viewing combined match totals across all 5 sets. Switch to Set 1–5 to record live taps."
                : "Recording \(store.snapshot.activeView.label) for \(store.snapshot.matchLabel). Only the 6 players in the game appear here."
        )
        .font(.footnote)
        .foregroundStyle(ImpactTheme.secondaryText)
        .accessibilityIdentifier("matchCaption")
    }

    private var setPicker: some View {
        HStack(spacing: 6) {
            ForEach(SetView.allCases, id: \.self) { view in
                Button(view.chipLabel) {
                    store.setActiveView(view)
                }
                .font(.caption.weight(store.snapshot.activeView == view ? .heavy : .semibold))
                .frame(maxWidth: .infinity, minHeight: 36)
                .background(store.snapshot.activeView == view ? ImpactTheme.primary : ImpactTheme.secondary.opacity(0.12))
                .foregroundStyle(store.snapshot.activeView == view ? Color.white : ImpactTheme.text)
                .clipShape(RoundedRectangle(cornerRadius: 8))
                .accessibilityIdentifier("setChip-\(view.rawValue)")
            }
        }
    }

    private var shorthandBar: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Shorthand")
                .font(.subheadline.weight(.semibold))
            HStack(spacing: 8) {
                TextField("3 K  ·  4 SR3  ·  Bailey to Khloe K", text: shorthandBinding)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .padding(10)
                    .background(ImpactTheme.card)
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                    .overlay(
                        RoundedRectangle(cornerRadius: 10)
                            .stroke(ImpactTheme.border, lineWidth: 1)
                    )
                    .accessibilityIdentifier("shorthandField")
                    .submitLabel(.done)
                    .onSubmit { store.submitShorthand() }
                Button("Log") {
                    store.submitShorthand()
                }
                .buttonStyle(.borderedProminent)
                .tint(ImpactTheme.primary)
                .accessibilityIdentifier("logShorthand")
            }
            if let message = store.shorthandMessage {
                Text(message)
                    .font(.caption)
                    .foregroundStyle(ImpactTheme.secondaryText)
                    .accessibilityIdentifier("shorthandMessage")
            } else {
                Text("One-person live codes: K, Err, IP, Ast, Dig, Blk, BA, BE, SR3/2/1, SRE, In, Ace, SE.")
                    .font(.caption)
                    .foregroundStyle(ImpactTheme.secondaryText)
            }
            HStack {
                Button(undoLabel) { store.undoLast() }
                    .disabled(store.lastEntry == nil)
                    .accessibilityIdentifier("undoButton")
                Spacer()
            }
        }
        .padding(12)
        .background(ImpactTheme.card)
        .clipShape(RoundedRectangle(cornerRadius: 12))
    }

    private var undoLabel: String {
        if let last = store.lastEntry {
            return "Undo (\(last.playerLabel) \(last.stat.shortLabel))"
        }
        return "Undo"
    }

    private var shorthandBinding: Binding<String> {
        Binding(
            get: { store.shorthandText },
            set: { store.shorthandText = $0 }
        )
    }

    private var impactStrip: some View {
        let totals = store.viewTotals
        let attempts = StatCalculator.totalAttempts(totals)
        return HStack(spacing: 8) {
            metricChip("Kills", "\(totals.kills) (\(StatCalculator.formatHitPct(kills: totals.kills, errors: totals.errors, attempts: attempts)))")
            metricChip("Dig / Blk", "\(totals.digs) / \(StatCalculator.formatBlockDelta(totals))")
            metricChip("Pass", StatCalculator.formatPassRating(totals))
            metricChip("Ace / SE", "\(totals.aces) / \(totals.serveErrors)")
        }
        .accessibilityIdentifier("impactStrip")
    }

    private func metricChip(_ label: String, _ value: String) -> some View {
        VStack(spacing: 2) {
            Text(value)
                .font(.caption2.weight(.bold).monospaced())
                .lineLimit(2)
                .minimumScaleFactor(0.6)
                .multilineTextAlignment(.center)
            Text(label)
                .font(.caption2)
                .foregroundStyle(ImpactTheme.secondaryText)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
        .background(ImpactTheme.card)
        .clipShape(RoundedRectangle(cornerRadius: 10))
    }

    private var courtSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("In Game (\(store.onCourtPlayers.count)/\(RosterDefaults.maxOnCourt))")
                .font(.headline)
            ForEach(store.onCourtPlayers) { player in
                PlayerStatCard(player: player)
            }
        }
    }

    private var benchSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Bench (\(store.benchPlayers.count))")
                .font(.headline)
            Text(
                store.courtIsFull
                    ? "Court is full (6/6). Tap Sub Out on an active player to open the bench."
                    : "Open spot on court (\(store.onCourtPlayers.count)/6). Tap Move In to put a bench player on the court."
            )
            .font(.caption)
            .foregroundStyle(ImpactTheme.secondaryText)

            ForEach(store.benchPlayers) { player in
                BenchPlayerRow(player: player)
            }
        }
    }
}

struct ScoreboardView: View {
    @Environment(MatchStore.self) private var store

    var body: some View {
        let isMatch = store.isMatchView
        let home = isMatch ? StatCalculator.setsWon(store.snapshot).home : currentScore.home
        let away = isMatch ? StatCalculator.setsWon(store.snapshot).away : currentScore.away

        HStack(spacing: 10) {
            Text(store.snapshot.clubName)
                .font(.caption.weight(.semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity, alignment: .trailing)
            scoreSide(value: home, side: .home, editable: !isMatch)
            Text(isMatch ? "Sets" : "vs")
                .font(.caption.weight(.bold))
                .foregroundStyle(.white.opacity(0.8))
            scoreSide(value: away, side: .away, editable: !isMatch)
            Text(store.snapshot.opponentName)
                .font(.caption.weight(.semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(12)
        .background(ImpactTheme.secondary)
        .foregroundStyle(.white)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .accessibilityIdentifier("scoreboard")
    }

    private var currentScore: SetScore {
        guard let setID = store.snapshot.activeView.setID else { return SetScore() }
        return StatCalculator.score(in: store.snapshot, setID: setID)
    }

    private func scoreSide(value: Int, side: ScoreSide, editable: Bool) -> some View {
        HStack(spacing: 6) {
            if editable {
                Button {
                    store.bumpScore(side: side, delta: -1)
                } label: {
                    Text("−")
                        .font(.headline.weight(.bold))
                        .frame(width: 28, height: 28)
                        .background(.white.opacity(0.16))
                        .clipShape(Circle())
                }
                .disabled(value <= 0)
                .accessibilityIdentifier(side == .home ? "homeScoreMinus" : "awayScoreMinus")
            }
            Text("\(value)")
                .font(.title2.weight(.heavy).monospaced())
                .lineLimit(1)
                .fixedSize(horizontal: true, vertical: false)
                .accessibilityIdentifier(side == .home ? "homeScore" : "awayScore")
            if editable {
                Button {
                    store.bumpScore(side: side, delta: 1)
                } label: {
                    Text("+")
                        .font(.headline.weight(.bold))
                        .frame(width: 28, height: 28)
                        .background(.white.opacity(0.16))
                        .clipShape(Circle())
                }
                .accessibilityIdentifier(side == .home ? "homeScorePlus" : "awayScorePlus")
            }
        }
        .buttonStyle(.plain)
        .foregroundStyle(.white)
    }
}
