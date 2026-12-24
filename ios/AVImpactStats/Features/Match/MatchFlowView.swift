import SwiftUI

struct MatchFlowView: View {
    @Environment(MatchStore.self) private var store
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    @State private var confirmResetPositions = false

    private var compactCourt: Bool { verticalSizeClass == .compact }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: compactCourt ? 2 : 4) {
                    ScoreboardView()
                    setPicker
                    if !compactCourt {
                        shorthandBar
                    }
                    courtSection
                    benchSection
                }
                .padding(.horizontal, compactCourt ? 6 : 8)
                .padding(.top, compactCourt ? 1 : 6)
                .padding(.bottom, compactCourt ? 44 : 88)
            }
            .background(ImpactTheme.page.ignoresSafeArea())
            .navigationBarTitleDisplayMode(.inline)
            .toolbar(compactCourt ? .hidden : .automatic, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    VStack(spacing: 0) {
                        Text("Impact Stats")
                            .font(compactCourt ? .caption.weight(.semibold) : .headline)
                        if !compactCourt {
                            Text(store.snapshot.clubName)
                                .font(.caption)
                                .foregroundStyle(ImpactTheme.secondaryText)
                        }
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
        .confirmationDialog(
            "Reset player positions to the starting rotation for this set? Stats, scores, names, and position codes will stay.",
            isPresented: $confirmResetPositions,
            titleVisibility: .visible
        ) {
            Button("Reset Positions", role: .destructive) {
                store.resetPositions()
            }
            Button("Cancel", role: .cancel) {}
        }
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
                .frame(maxWidth: .infinity, minHeight: compactCourt ? 18 : 28)
                .background(store.snapshot.activeView == view ? ImpactTheme.primary : ImpactTheme.secondary.opacity(0.12))
                .foregroundStyle(store.snapshot.activeView == view ? Color.white : ImpactTheme.text)
                .clipShape(RoundedRectangle(cornerRadius: 8))
                .accessibilityIdentifier("setChip-\(view.rawValue)")
            }
        }
    }

    private var shorthandBar: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                TextField("3 K · 4 SR3 · Bailey to Khloe K", text: shorthandBinding)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .padding(8)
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
                Button("Undo") { store.undoLast() }
                    .disabled(store.lastEntry == nil && !store.canUndoPositions)
                    .accessibilityIdentifier("undoButton")
                    .accessibilityLabel(undoLabel)
            }
            if let message = store.shorthandMessage {
                Text(message)
                    .font(.caption2)
                    .foregroundStyle(ImpactTheme.secondaryText)
                    .accessibilityIdentifier("shorthandMessage")
            }
        }
        .padding(8)
        .background(ImpactTheme.card)
        .clipShape(RoundedRectangle(cornerRadius: 12))
    }

    private var undoLabel: String {
        if store.canUndoPositions {
            return "Undo (Reset Positions)"
        }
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
        VStack(alignment: .leading, spacing: compactCourt ? 1 : 3) {
            rotationBar
            if let libero = store.designatedLibero {
                LiberoStatCard(player: libero)
            }
            if !compactCourt {
                Text("In Game (\(store.onCourtPlayers.count)/\(RosterDefaults.maxOnCourt))")
                    .font(.caption.weight(.semibold))
            }
            ForEach(store.onCourtPlayers) { player in
                PlayerStatCard(player: player)
            }
        }
    }

    private var rotationBar: some View {
        let rotation = store.rotation
        let serving = store.snapshot.players.first { $0.id == rotation.servingPlayerId }
        let libero = store.snapshot.players.first { $0.id == rotation.liberoId }
        let replaced = store.snapshot.players.first { $0.id == rotation.liberoReplacedId }
        let liberoOnCourt = rotation.isLiberoActive
        let canBringIn = libero != nil && !liberoOnCourt && RotationLogic.liberoTargetId(rotation) != nil
        let canTakeOut = liberoOnCourt

        return VStack(alignment: .leading, spacing: compactCourt ? 2 : 4) {
            HStack(spacing: 8) {
                Button("Rotate") { store.advanceRotation() }
                    .font(.caption.weight(.heavy))
                    .buttonStyle(.borderedProminent)
                    .tint(ImpactTheme.secondary)
                    .accessibilityIdentifier("rotateButton")
                    .accessibilityLabel("Advance rotation")
                Button("Reset Positions") { confirmResetPositions = true }
                    .font(.caption2.weight(.bold))
                    .accessibilityIdentifier("resetPositionsButton")
                Text(serving.map { "Serve: \($0.shortCourtName) · Pos 1" } ?? "Set rotation 1–6")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(ImpactTheme.secondaryText)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                if compactCourt {
                    Text("Libero")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(ImpactTheme.secondaryText)
                    Picker("Designated libero", selection: liberoBinding) {
                        Text("None").tag("")
                        ForEach(store.snapshot.players) { player in
                            Text(liberoOptionLabel(player))
                                .tag(player.id)
                        }
                    }
                    .pickerStyle(.menu)
                    .lineLimit(1)
                    .accessibilityIdentifier("liberoPicker")
                    if canBringIn {
                        Button("Libero In") { store.bringLiberoIn() }
                            .font(.caption2.weight(.bold))
                            .accessibilityIdentifier("liberoInButton")
                    }
                    if canTakeOut {
                        Button("Libero Out") { store.takeLiberoOut() }
                            .font(.caption2.weight(.bold))
                            .accessibilityIdentifier("liberoOutButton")
                    }
                }
                Spacer(minLength: 0)
            }
            if !compactCourt {
            HStack(spacing: 8) {
                Text("Libero")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(ImpactTheme.secondaryText)
                Picker("Designated libero", selection: liberoBinding) {
                    Text("None").tag("")
                    ForEach(store.snapshot.players) { player in
                        Text(liberoOptionLabel(player))
                            .tag(player.id)
                    }
                }
                .pickerStyle(.menu)
                .lineLimit(1)
                .accessibilityIdentifier("liberoPicker")
                if canBringIn {
                    Button("Libero In") { store.bringLiberoIn() }
                        .font(.caption2.weight(.bold))
                        .accessibilityIdentifier("liberoInButton")
                }
                if canTakeOut {
                    Button("Libero Out") { store.takeLiberoOut() }
                        .font(.caption2.weight(.bold))
                        .accessibilityIdentifier("liberoOutButton")
                }
                Spacer(minLength: 0)
            }
            }
            if !compactCourt {
                if let libero {
                    Text(
                        liberoOnCourt
                            ? "L \(libero.shortCourtName)\(replaced.map { " for \($0.shortCourtName)" } ?? "")"
                            : "L \(libero.shortCourtName) on bench\(replaced.map { " · covers \($0.shortCourtName)" } ?? "")"
                    )
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(Color(hex: "#0F766E"))
                    .accessibilityIdentifier("liberoStatus")
                } else {
                    Text("No libero designated")
                        .font(.caption2)
                        .foregroundStyle(ImpactTheme.secondaryText)
                        .accessibilityIdentifier("liberoStatus")
                }
            }
        }
        .padding(compactCourt ? 2 : 6)
        .background(ImpactTheme.card)
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("rotationBar")
    }

    private var liberoBinding: Binding<String> {
        Binding(
            get: { store.rotation.liberoId ?? "" },
            set: { store.designateLibero($0.isEmpty ? nil : $0) }
        )
    }

    private func liberoOptionLabel(_ player: Player) -> String {
        let base = player.number.isEmpty ? player.name : "#\(player.number) \(player.shortCourtName)"
        return player.shownPositionCode.isEmpty ? base : "\(base) · \(player.shownPositionCode)"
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
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    private var compactScoreboard: Bool { verticalSizeClass == .compact }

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
        .padding(compactScoreboard ? 2 : 10)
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
                        .frame(width: compactScoreboard ? 22 : 28, height: compactScoreboard ? 22 : 28)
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
                        .frame(width: compactScoreboard ? 22 : 28, height: compactScoreboard ? 22 : 28)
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
