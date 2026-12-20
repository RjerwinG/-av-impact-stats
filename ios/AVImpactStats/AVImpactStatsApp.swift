import SwiftUI

@main
struct AVImpactStatsApp: App {
    @State private var store = MatchStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
        }
    }
}
