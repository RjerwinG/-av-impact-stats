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
                        Text("None").tag(Optional<String>.none)
                        ForEach(store.snapshot.players) { player in
                            Text(player.tag).tag(Optional(player.id))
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
                TextField("Name", text: nameBinding(player.id))
                    .textFieldStyle(.roundedBorder)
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

    private var liberoBinding: Binding<String?> {
        Binding(
            get: { store.rotation.liberoId },
            set: { store.designateLibero($0) }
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
}
