import SwiftUI

struct RosterSetupView: View {
    @Environment(MatchStore.self) private var store
    @State private var newNumber = ""
    @State private var newName = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Match") {
                    TextField("Club name", text: clubBinding)
                        .accessibilityIdentifier("clubNameField")
                    TextField("Opponent", text: opponentBinding)
                        .accessibilityIdentifier("opponentNameField")
                    TextField("Match label", text: matchLabelBinding)
                        .accessibilityIdentifier("matchLabelField")
                }

                Section("Libero") {
                    Picker("Designated libero", selection: liberoBinding) {
                        Text("None").tag("")
                        ForEach(store.snapshot.players) { player in
                            Text(player.shownPositionCode.isEmpty ? player.tag : "\(player.tag) · \(player.shownPositionCode)")
                                .tag(player.id)
                        }
                    }
                    .accessibilityIdentifier("rosterLiberoPicker")
                }

                Section("On Court (\(store.onCourtPlayers.count) / \(RosterDefaults.maxOnCourt))") {
                    ForEach(store.onCourtPlayers) { player in
                        rosterRow(player, court: true)
                    }
                }

                Section("Bench (\(store.benchPlayers.count))") {
                    ForEach(store.benchPlayers) { player in
                        rosterRow(player, court: false)
                    }
                }

                Section("Add player") {
                    TextField("Jersey #", text: $newNumber)
                        .keyboardType(.numberPad)
                    TextField("Player name", text: $newName)
                    Button("Add to bench") {
                        store.addPlayer(number: newNumber, name: newName, toCourt: false)
                        newNumber = ""
                        newName = ""
                    }
                    Button("Add to court") {
                        store.addPlayer(number: newNumber, name: newName, toCourt: true)
                        newNumber = ""
                        newName = ""
                    }
                    .disabled(store.courtIsFull)
                }
            }
            .navigationTitle("Roster & Match Setup")
            .accessibilityIdentifier("rosterSetupView")
        }
    }

    private func rosterRow(_ player: Player, court: Bool) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                TextField("#", text: numberBinding(player.id))
                    .frame(width: 56)
                    .textFieldStyle(.roundedBorder)
                VStack(alignment: .leading, spacing: 2) {
                    TextField("Name", text: nameBinding(player.id))
                        .textFieldStyle(.roundedBorder)
                    if !player.shownPositionCode.isEmpty {
                        Text(player.shownPositionCode)
                            .font(.caption2.weight(.heavy))
                            .foregroundStyle(ImpactTheme.secondaryText)
                            .accessibilityIdentifier("rosterPositionCode-\(player.id)")
                    }
                }
            }
            HStack {
                Picker("Position", selection: positionBinding(player.id)) {
                    Text("—").tag("")
                    ForEach(PositionCodes.standard, id: \.self) { code in
                        Text(code).tag(code)
                    }
                    Text("Custom").tag("CUSTOM")
                }
                .pickerStyle(.menu)
                .accessibilityIdentifier("positionCode-\(player.id)")
                if positionBinding(player.id).wrappedValue == "CUSTOM" {
                    TextField("Code", text: customPositionBinding(player.id))
                        .textInputAutocapitalization(.characters)
                        .frame(width: 72)
                        .textFieldStyle(.roundedBorder)
                        .accessibilityIdentifier("customPositionCode-\(player.id)")
                }
            }
            HStack {
                Button(court ? "To Bench" : (store.courtIsFull ? "Court Full" : "To Court")) {
                    store.movePlayer(player.id, toCourt: !court)
                }
                .disabled(!court && store.courtIsFull)
                Spacer()
                Button("Remove", role: .destructive) {
                    store.removePlayer(id: player.id)
                }
                .disabled(store.snapshot.players.count <= 1)
            }
            .font(.caption.weight(.semibold))
        }
        .padding(.vertical, 4)
    }

    private var liberoBinding: Binding<String> {
        Binding(
            get: { store.rotation.liberoId ?? "" },
            set: { store.designateLibero($0.isEmpty ? nil : $0) }
        )
    }

    private var clubBinding: Binding<String> {
        Binding(get: { store.snapshot.clubName }, set: { store.updateClubName($0) })
    }

    private var opponentBinding: Binding<String> {
        Binding(get: { store.snapshot.opponentName }, set: { store.updateOpponentName($0) })
    }

    private var matchLabelBinding: Binding<String> {
        Binding(get: { store.snapshot.matchLabel }, set: { store.updateMatchLabel($0) })
    }

    private func numberBinding(_ id: String) -> Binding<String> {
        Binding(
            get: { store.snapshot.players.first { $0.id == id }?.number ?? "" },
            set: { store.updatePlayer(id: id, number: $0) }
        )
    }

    private func nameBinding(_ id: String) -> Binding<String> {
        Binding(
            get: { store.snapshot.players.first { $0.id == id }?.name ?? "" },
            set: { store.updatePlayer(id: id, name: $0) }
        )
    }

    private func positionBinding(_ id: String) -> Binding<String> {
        Binding(
            get: {
                let code = store.snapshot.players.first { $0.id == id }?.shownPositionCode ?? ""
                if code.isEmpty { return "" }
                return PositionCodes.standard.contains(code) ? code : "CUSTOM"
            },
            set: { value in
                if value == "CUSTOM" {
                    let current = store.snapshot.players.first { $0.id == id }?.shownPositionCode ?? ""
                    if PositionCodes.standard.contains(current) || current.isEmpty {
                        store.updatePlayer(id: id, positionCode: "X")
                    }
                    return
                }
                store.updatePlayer(id: id, positionCode: value)
            }
        )
    }

    private func customPositionBinding(_ id: String) -> Binding<String> {
        Binding(
            get: { store.snapshot.players.first { $0.id == id }?.shownPositionCode ?? "" },
            set: { store.updatePlayer(id: id, positionCode: $0) }
        )
    }
}
