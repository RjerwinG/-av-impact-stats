import SwiftUI

struct RootView: View {
    @Environment(MatchStore.self) private var store

    var body: some View {
        @Bindable var store = store
        TabView(selection: $store.selectedTab) {
            MatchFlowView()
                .tabItem { Label("Court", systemImage: "sportscourt") }
                .tag(AppTab.court)
                .accessibilityIdentifier("tabCourt")

            ImpactSummaryView()
                .tabItem { Label("Impact", systemImage: "chart.bar.fill") }
                .tag(AppTab.impact)
                .accessibilityIdentifier("tabImpact")

            RosterSetupView()
                .tabItem { Label("Roster", systemImage: "person.3") }
                .tag(AppTab.roster)
                .accessibilityIdentifier("tabRoster")
        }
        .tint(ImpactTheme.primary)
        .sheet(item: subOutBinding) { player in
            SubOutSheet(player: player)
                .presentationDetents([.medium, .large])
        }
        .confirmationDialog(
            store.pendingStatMenu?.category.menuTitle ?? "Stat",
            isPresented: statMenuPresented,
            titleVisibility: .visible
        ) {
            if let category = store.pendingStatMenu?.category {
                ForEach(category.options, id: \.stat) { option in
                    Button(option.label) {
                        store.recordPendingMenuStat(option.stat)
                    }
                }
            }
            Button("Cancel", role: .cancel) { store.cancelStatMenu() }
        }
        .confirmationDialog(
            "Pass rating",
            isPresented: receiveDialogPresented,
            titleVisibility: .visible
        ) {
            Button("3 – Perfect") { recordPendingReceive(.sr3) }
            Button("2 – Good") { recordPendingReceive(.sr2) }
            Button("1 – Poor") { recordPendingReceive(.sr1) }
            Button("SRE – Receive Error") { recordPendingReceive(.sre) }
            Button("Cancel", role: .cancel) { store.pendingReceivePlayerID = nil }
        }
        .confirmationDialog(
            "Block",
            isPresented: blockDialogPresented,
            titleVisibility: .visible
        ) {
            Button("+1 Block") { recordPendingBlock(.blocks) }
            Button("+0.5 Block Assist") { recordPendingBlock(.blockAssists) }
            Button("−1 Block Error") { recordPendingBlock(.blockErrors) }
            Button("Cancel", role: .cancel) { store.pendingBlockPlayerID = nil }
        }
    }

    private var subOutBinding: Binding<Player?> {
        Binding(
            get: { store.subOutPlayer },
            set: { store.subOutPlayerID = $0?.id }
        )
    }

    private var statMenuPresented: Binding<Bool> {
        Binding(
            get: { store.pendingStatMenu != nil },
            set: { if !$0 { store.cancelStatMenu() } }
        )
    }

    private var receiveDialogPresented: Binding<Bool> {
        Binding(
            get: { store.pendingReceivePlayerID != nil },
            set: { if !$0 { store.pendingReceivePlayerID = nil } }
        )
    }

    private var blockDialogPresented: Binding<Bool> {
        Binding(
            get: { store.pendingBlockPlayerID != nil },
            set: { if !$0 { store.pendingBlockPlayerID = nil } }
        )
    }

    private func recordPendingReceive(_ stat: StatKey) {
        if let id = store.pendingReceivePlayerID {
            store.recordTap(playerID: id, stat: stat)
        }
        store.pendingReceivePlayerID = nil
        store.shorthandText = ""
    }

    private func recordPendingBlock(_ stat: StatKey) {
        if let id = store.pendingBlockPlayerID {
            store.recordTap(playerID: id, stat: stat)
        }
        store.pendingBlockPlayerID = nil
    }
}
