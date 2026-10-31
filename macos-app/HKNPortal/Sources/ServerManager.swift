import Foundation
import Cocoa

final class ServerManager {
    static let shared = ServerManager()

    let defaultURL = URL(string: "http://localhost:3000")!
    private var serverProcess: Process?
    private var isStarting = false

    // Proje çalışma dizini
    let projectDirectory: String = {
        // Öncelikli olarak proje dizinini kontrol et
        let standardPath = "/Users/onuraydin/.gemini/antigravity/scratch/hkn-otomotiv-guncel"
        if FileManager.default.fileExists(atPath: standardPath) {
            return standardPath
        }
        // Alternatif: Uygulama paketinin yanındaki dizinler
        let bundleURL = Bundle.main.bundleURL
        let candidate = bundleURL.deletingLastPathComponent().deletingLastPathComponent().path
        if FileManager.default.fileExists(atPath: candidate + "/package.json") {
            return candidate
        }
        return standardPath
    }()

    // Node binary yolunu tespit et
    var nodePath: String {
        let candidates = [
            "/Users/onuraydin/.nvm/versions/node/v24.15.0/bin/node",
            "/usr/local/bin/node",
            "/opt/homebrew/bin/node",
            "/usr/bin/node"
        ]
        for path in candidates {
            if FileManager.default.fileExists(atPath: path) {
                return path
            }
        }
        return "/usr/local/bin/node"
    }

    var npmPath: String {
        let candidates = [
            "/Users/onuraydin/.nvm/versions/node/v24.15.0/bin/npm",
            "/usr/local/bin/npm",
            "/opt/homebrew/bin/npm"
        ]
        for path in candidates {
            if FileManager.default.fileExists(atPath: path) {
                return path
            }
        }
        return "/usr/local/bin/npm"
    }

    // 1. Sunucu çalışıyor mu kontrol et (Hızlı ping)
    func pingServer(completion: @escaping (Bool) -> Void) {
        var request = URLRequest(url: defaultURL, cachePolicy: .reloadIgnoringLocalAndRemoteCacheData, timeoutInterval: 1.2)
        request.httpMethod = "HEAD"

        let task = URLSession.shared.dataTask(with: request) { _, response, error in
            if let http = response as? HTTPURLResponse, (200...499).contains(http.statusCode) {
                DispatchQueue.main.async { completion(true) }
            } else if error == nil && response != nil {
                DispatchQueue.main.async { completion(true) }
            } else {
                DispatchQueue.main.async { completion(false) }
            }
        }
        task.resume()
    }

    // 2. Gerekiyorsa arka planda Next.js sunucusunu başlat
    func ensureServerRunning(
        onStatus: @escaping (String) -> Void,
        completion: @escaping (Bool) -> Void
    ) {
        // Önce hemen kontrol et
        pingServer { [weak self] isOnline in
            guard let self = self else { return }
            if isOnline {
                onStatus("Sunucu Aktif. Arayüz Yükleniyor...")
                completion(true)
                return
            }

            if self.isStarting {
                return
            }
            self.isStarting = true

            onStatus("HKN Portal Yerel Sunucusu Başlatılıyor...")
            self.launchBackgroundServer()

            // Sunucu hazır olana kadar her 500 ms'de bir yokla (En fazla 30 saniye)
            var attempts = 0
            let maxAttempts = 60

            Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { timer in
                attempts += 1
                self.pingServer { ready in
                    if ready {
                        timer.invalidate()
                        self.isStarting = false
                        onStatus("Sistem Hazır! Giriş Yapılıyor...")
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                            completion(true)
                        }
                    } else if attempts >= maxAttempts {
                        timer.invalidate()
                        self.isStarting = false
                        onStatus("Sunucu başlatılamadı. Lütfen terminalden kontrol edin.")
                        completion(false)
                    } else if attempts % 4 == 0 {
                        onStatus("Veritabanı ve modüller hazırlanıyor (\(attempts / 2)s)...")
                    }
                }
            }
        }
    }

    private func launchBackgroundServer() {
        let task = Process()
        let pipe = Pipe()
        task.standardOutput = pipe
        task.standardError = pipe

        // Next.js binary direkt veya npm run start
        let nextBin = "\(projectDirectory)/node_modules/.bin/next"
        if FileManager.default.fileExists(atPath: nextBin) && FileManager.default.fileExists(atPath: nodePath) {
            task.executableURL = URL(fileURLWithPath: nodePath)
            task.arguments = [nextBin, "start", "-p", "3000"]
        } else {
            task.executableURL = URL(fileURLWithPath: "/bin/zsh")
            task.arguments = ["-l", "-c", "cd '\(projectDirectory)' && npm run start"]
        }

        task.currentDirectoryURL = URL(fileURLWithPath: projectDirectory)

        var env = ProcessInfo.processInfo.environment
        env["PORT"] = "3000"
        env["PATH"] = "/Users/onuraydin/.nvm/versions/node/v24.15.0/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        task.environment = env

        do {
            try task.run()
            self.serverProcess = task
        } catch {
            print("Server launch error: \(error)")
        }
    }

    func terminate() {
        if let proc = serverProcess, proc.isRunning {
            proc.terminate()
        }
    }
}
