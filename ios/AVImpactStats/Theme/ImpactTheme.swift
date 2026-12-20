import SwiftUI

enum ImpactTheme {
    static let primary = Color(hex: "#E36A12")
    static let secondary = Color(hex: "#10243F")
    static let page = Color(hex: "#E8EEF3")
    static let card = Color.white
    static let subtle = Color(hex: "#F3F6F8")
    static let text = Color(hex: "#14202B")
    static let secondaryText = Color(hex: "#4B5B6A")
    static let success = Color(hex: "#157A3A")
    static let danger = Color(hex: "#C42323")
    static let border = Color(hex: "#CFD8E0")
}

extension Color {
    init(hex: String) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var value: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&value)
        let r = Double((value >> 16) & 0xFF) / 255
        let g = Double((value >> 8) & 0xFF) / 255
        let b = Double(value & 0xFF) / 255
        self.init(red: r, green: g, blue: b)
    }
}
