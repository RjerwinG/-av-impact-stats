import SwiftUI

struct SubOutSheet: View {
    @Environment(MatchStore.self) private var store
    let player: Player

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Text("Sub out \(player.tag). Pick who comes in.")
                        .foregroundStyle(ImpactTheme.secondaryText)
                }
                Section("Bench") {
                    ForEach(store.benchPlayers) { benchPlayer in
                        HStack {
                            Text("#\(benchPlayer.number) \(benchPlayer.name)")
                            if store.rotation.liberoId == benchPlayer.id {
                                Text("L")
                                    .font(.caption2.weight(.black))
                                    .padding(.horizontal, 4)
                                    .padding(.vertical, 1)
                                    .background(Color(hex: "#0F766E"))
                                    .foregroundStyle(.white)
                                    .clipShape(RoundedRectangle(cornerRadius: 4))
                            }
                            Spacer()
                            Button("Sub In") {
                                store.confirmSubIn(benchPlayerID: benchPlayer.id)
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(ImpactTheme.primary)
                            .accessibilityIdentifier("subIn-\(benchPlayer.id)")
                        }
                    }
                }
            }
            .navigationTitle("Choose a sub")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { store.cancelSubOut() }
                        .accessibilityIdentifier("cancelSubOut")
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Just Sub Out") { store.justSubOut() }
                        .accessibilityIdentifier("justSubOut")
                }
            }
        }
        .accessibilityIdentifier("subOutSheet")
    }
}
