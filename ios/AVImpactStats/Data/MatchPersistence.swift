import Foundation

protocol MatchPersisting {
    func load() -> MatchSnapshot?
    func save(_ snapshot: MatchSnapshot)
    func reset()
}

final class FileMatchPersistence: MatchPersisting {
    static let storageKey = "av-impact-stats-v1"

    private let fileURL: URL
    private let encoder = JSONEncoder()
    private let decoder = JSONDecoder()

    init(fileURL: URL? = nil, fileManager: FileManager = .default) {
        if let fileURL {
            self.fileURL = fileURL
        } else {
            let folder = fileManager.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
                ?? fileManager.temporaryDirectory
            let directory = folder.appendingPathComponent("AVImpactStats", isDirectory: true)
            try? fileManager.createDirectory(at: directory, withIntermediateDirectories: true)
            self.fileURL = directory.appendingPathComponent("\(Self.storageKey).json")
        }
    }

    func load() -> MatchSnapshot? {
        guard let data = try? Data(contentsOf: fileURL) else { return nil }
        return try? decoder.decode(MatchSnapshot.self, from: data)
    }

    func save(_ snapshot: MatchSnapshot) {
        guard let data = try? encoder.encode(snapshot) else { return }
        try? data.write(to: fileURL, options: [.atomic])
    }

    func reset() {
        try? FileManager.default.removeItem(at: fileURL)
    }
}

final class MemoryMatchPersistence: MatchPersisting {
    private var snapshot: MatchSnapshot?

    func load() -> MatchSnapshot? { snapshot }

    func save(_ snapshot: MatchSnapshot) {
        self.snapshot = snapshot
    }

    func reset() {
        snapshot = nil
    }
}
