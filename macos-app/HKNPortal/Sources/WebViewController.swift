import Cocoa
import WebKit

final class WebViewController: NSViewController, WKNavigationDelegate, WKUIDelegate {
    private var webView: WKWebView!
    private var splashView: NSVisualEffectView!
    private var spinner: NSProgressIndicator!
    private var statusLabel: NSTextField!
    private var retryButton: NSButton!
    private var hasLoadedOnce = false

    override func loadView() {
        let container = NSView(frame: NSRect(x: 0, y: 0, width: 1340, height: 860))
        container.wantsLayer = true
        container.layer?.backgroundColor = NSColor(red: 0.973, green: 0.980, blue: 0.988, alpha: 1.0).cgColor // Slate-50
        self.view = container

        setupWebView()
        setupSplashView()
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        startConnectionFlow()
    }

    // MARK: - WKWebView Setup
    private func setupWebView() {
        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.websiteDataStore = WKWebsiteDataStore.default()
        config.allowsAirPlayForMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        // Kamera & Mikrofon erişimi için webview ayarları
        if #available(macOS 12.0, *) {
            config.preferences.isElementFullscreenEnabled = true
        }

        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.customUserAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 HKNPortalNative/1.0"

        // Siyah ekranı %100 engelleyen arka plan ayarı
        webView.setValue(false, forKey: "drawsBackground")
        webView.alphaValue = 0.0

        view.addSubview(webView)
    }

    // MARK: - Apple Liquid Glass Splash / Loading Screen
    private func setupSplashView() {
        splashView = NSVisualEffectView(frame: view.bounds)
        splashView.autoresizingMask = [.width, .height]
        splashView.material = .underWindowBackground
        splashView.blendingMode = .behindWindow
        splashView.state = .active
        splashView.wantsLayer = true

        let centerBox = NSView(frame: NSRect(x: 0, y: 0, width: 380, height: 380))
        centerBox.translatesAutoresizingMaskIntoConstraints = false
        splashView.addSubview(centerBox)

        // 1. Apple Squircle Gradient Badge Icon
        let iconBadge = NSView()
        iconBadge.translatesAutoresizingMaskIntoConstraints = false
        iconBadge.wantsLayer = true
        iconBadge.layer?.cornerRadius = 28
        iconBadge.layer?.masksToBounds = false
        iconBadge.layer?.shadowColor = NSColor(red: 0.97, green: 0.45, blue: 0.09, alpha: 0.4).cgColor
        iconBadge.layer?.shadowOffset = CGSize(width: 0, height: -8)
        iconBadge.layer?.shadowRadius = 24
        iconBadge.layer?.shadowOpacity = 1.0

        let gradientLayer = CAGradientLayer()
        gradientLayer.colors = [
            NSColor(red: 0.98, green: 0.45, blue: 0.09, alpha: 1.0).cgColor, // orange-500
            NSColor(red: 0.96, green: 0.62, blue: 0.04, alpha: 1.0).cgColor, // amber-500
            NSColor(red: 0.96, green: 0.25, blue: 0.37, alpha: 1.0).cgColor  // rose-500
        ]
        gradientLayer.startPoint = CGPoint(x: 0, y: 0)
        gradientLayer.endPoint = CGPoint(x: 1, y: 1)
        gradientLayer.cornerRadius = 28
        iconBadge.layer?.addSublayer(gradientLayer)

        let wrenchImageView = NSImageView()
        wrenchImageView.translatesAutoresizingMaskIntoConstraints = false
        if let icon = NSImage(systemSymbolName: "wrench.and.screwdriver.fill", accessibilityDescription: nil) ??
                      NSImage(systemSymbolName: "wrench.fill", accessibilityDescription: nil) {
            let conf = NSImage.SymbolConfiguration(pointSize: 42, weight: .bold)
            wrenchImageView.image = icon.withSymbolConfiguration(conf)
            wrenchImageView.contentTintColor = .white
        }
        iconBadge.addSubview(wrenchImageView)

        // 2. Title Typography
        let titleLabel = NSTextField(labelWithString: "HKN PORTAL")
        titleLabel.translatesAutoresizingMaskIntoConstraints = false
        titleLabel.font = NSFont.systemFont(ofSize: 22, weight: .heavy)
        titleLabel.textColor = NSColor(red: 0.09, green: 0.12, blue: 0.17, alpha: 1.0)
        titleLabel.alignment = .center

        let subtitleLabel = NSTextField(labelWithString: "Otomotiv ERP & Yedek Parça Yönetim Sistemi")
        subtitleLabel.translatesAutoresizingMaskIntoConstraints = false
        subtitleLabel.font = NSFont.systemFont(ofSize: 12, weight: .medium)
        subtitleLabel.textColor = NSColor.secondaryLabelColor
        subtitleLabel.alignment = .center

        // 3. Apple Liquid Glass Pill Badge
        let pillBadge = NSView()
        pillBadge.translatesAutoresizingMaskIntoConstraints = false
        pillBadge.wantsLayer = true
        pillBadge.layer?.cornerRadius = 12
        pillBadge.layer?.backgroundColor = NSColor.white.withAlphaComponent(0.7).cgColor
        pillBadge.layer?.borderColor = NSColor.black.withAlphaComponent(0.06).cgColor
        pillBadge.layer?.borderWidth = 1

        let pulseDot = NSView()
        pulseDot.translatesAutoresizingMaskIntoConstraints = false
        pulseDot.wantsLayer = true
        pulseDot.layer?.cornerRadius = 4
        pulseDot.layer?.backgroundColor = NSColor(red: 0.06, green: 0.73, blue: 0.51, alpha: 1.0).cgColor // emerald-500

        let pillText = NSTextField(labelWithString: "MACBOOK CANLI UYGULAMA")
        pillText.translatesAutoresizingMaskIntoConstraints = false
        pillText.font = NSFont.monospacedSystemFont(ofSize: 10, weight: .black)
        pillText.textColor = NSColor(red: 0.06, green: 0.45, blue: 0.32, alpha: 1.0)

        pillBadge.addSubview(pulseDot)
        pillBadge.addSubview(pillText)

        // 4. Progress Spinner & Status
        spinner = NSProgressIndicator()
        spinner.translatesAutoresizingMaskIntoConstraints = false
        spinner.style = .spinning
        spinner.controlSize = .small
        spinner.startAnimation(nil)

        statusLabel = NSTextField(labelWithString: "Sistem ve Modüller Başlatılıyor...")
        statusLabel.translatesAutoresizingMaskIntoConstraints = false
        statusLabel.font = NSFont.systemFont(ofSize: 12, weight: .semibold)
        statusLabel.textColor = NSColor(red: 0.35, green: 0.40, blue: 0.48, alpha: 1.0)
        statusLabel.alignment = .center

        // 5. Retry Button (Hidden initially)
        retryButton = NSButton(title: "Yeniden Bağlan", target: self, action: #selector(handleRetryClicked))
        retryButton.translatesAutoresizingMaskIntoConstraints = false
        retryButton.bezelStyle = .rounded
        retryButton.controlSize = .regular
        retryButton.isHidden = true

        centerBox.addSubview(iconBadge)
        centerBox.addSubview(titleLabel)
        centerBox.addSubview(subtitleLabel)
        centerBox.addSubview(pillBadge)
        centerBox.addSubview(spinner)
        centerBox.addSubview(statusLabel)
        centerBox.addSubview(retryButton)

        NSLayoutConstraint.activate([
            centerBox.centerXAnchor.constraint(equalTo: splashView.centerXAnchor),
            centerBox.centerYAnchor.constraint(equalTo: splashView.centerYAnchor),
            centerBox.widthAnchor.constraint(equalToConstant: 380),

            iconBadge.topAnchor.constraint(equalTo: centerBox.topAnchor),
            iconBadge.centerXAnchor.constraint(equalTo: centerBox.centerXAnchor),
            iconBadge.widthAnchor.constraint(equalToConstant: 92),
            iconBadge.heightAnchor.constraint(equalToConstant: 92),

            wrenchImageView.centerXAnchor.constraint(equalTo: iconBadge.centerXAnchor),
            wrenchImageView.centerYAnchor.constraint(equalTo: iconBadge.centerYAnchor),

            titleLabel.topAnchor.constraint(equalTo: iconBadge.bottomAnchor, constant: 18),
            titleLabel.centerXAnchor.constraint(equalTo: centerBox.centerXAnchor),

            subtitleLabel.topAnchor.constraint(equalTo: titleLabel.bottomAnchor, constant: 4),
            subtitleLabel.centerXAnchor.constraint(equalTo: centerBox.centerXAnchor),

            pillBadge.topAnchor.constraint(equalTo: subtitleLabel.bottomAnchor, constant: 14),
            pillBadge.centerXAnchor.constraint(equalTo: centerBox.centerXAnchor),
            pillBadge.heightAnchor.constraint(equalToConstant: 24),

            pulseDot.leadingAnchor.constraint(equalTo: pillBadge.leadingAnchor, constant: 10),
            pulseDot.centerYAnchor.constraint(equalTo: pillBadge.centerYAnchor),
            pulseDot.widthAnchor.constraint(equalToConstant: 8),
            pulseDot.heightAnchor.constraint(equalToConstant: 8),

            pillText.leadingAnchor.constraint(equalTo: pulseDot.trailingAnchor, constant: 6),
            pillText.trailingAnchor.constraint(equalTo: pillBadge.trailingAnchor, constant: -10),
            pillText.centerYAnchor.constraint(equalTo: pillBadge.centerYAnchor),

            spinner.topAnchor.constraint(equalTo: pillBadge.bottomAnchor, constant: 24),
            spinner.centerXAnchor.constraint(equalTo: centerBox.centerXAnchor),

            statusLabel.topAnchor.constraint(equalTo: spinner.bottomAnchor, constant: 10),
            statusLabel.leadingAnchor.constraint(equalTo: centerBox.leadingAnchor, constant: 16),
            statusLabel.trailingAnchor.constraint(equalTo: centerBox.trailingAnchor, constant: -16),

            retryButton.topAnchor.constraint(equalTo: statusLabel.bottomAnchor, constant: 14),
            retryButton.centerXAnchor.constraint(equalTo: centerBox.centerXAnchor),
            retryButton.bottomAnchor.constraint(equalTo: centerBox.bottomAnchor)
        ])

        view.addSubview(splashView)

        // Gradient frame sync
        DispatchQueue.main.async {
            gradientLayer.frame = iconBadge.bounds
        }
    }

    // MARK: - Connection & Server Flow
    private func startConnectionFlow() {
        retryButton.isHidden = true
        spinner.startAnimation(nil)

        ServerManager.shared.ensureServerRunning(onStatus: { [weak self] status in
            DispatchQueue.main.async {
                self?.statusLabel.stringValue = status
            }
        }) { [weak self] isOnline in
            guard let self = self else { return }
            if isOnline {
                self.loadPortal()
            } else {
                self.spinner.stopAnimation(nil)
                self.retryButton.isHidden = false
            }
        }
    }

    private func loadPortal() {
        statusLabel.stringValue = "Canlı Sistem Arayüzü Yükleniyor..."
        let request = URLRequest(
            url: ServerManager.shared.defaultURL,
            cachePolicy: .useProtocolCachePolicy,
            timeoutInterval: 30
        )
        webView.load(request)
    }

    @objc private func handleRetryClicked() {
        startConnectionFlow()
    }

    // MARK: - WKNavigationDelegate
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if !hasLoadedOnce {
            hasLoadedOnce = true

            // Kusursuz CoreAnimation yumuşak geçişi (Sıfır siyah ekran)
            NSAnimationContext.runAnimationGroup({ context in
                context.duration = 0.35
                context.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
                self.webView.animator().alphaValue = 1.0
                self.splashView.animator().alphaValue = 0.0
            }, completionHandler: {
                self.splashView.isHidden = true
            })
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        handleLoadFailure(error: error)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        handleLoadFailure(error: error)
    }

    private func handleLoadFailure(error: Error) {
        let nsError = error as NSError
        if nsError.code == NSURLErrorCancelled {
            return
        }

        splashView.isHidden = false
        splashView.alphaValue = 1.0
        webView.alphaValue = 0.0
        hasLoadedOnce = false
        spinner.stopAnimation(nil)
        retryButton.isHidden = false
        statusLabel.stringValue = "Bağlantı kesildi: \(error.localizedDescription)"
    }

    // MARK: - WKUIDelegate (Camera & Microphone for QR & Face Attendance)
    @available(macOS 12.0, *)
    func webView(
        _ webView: WKWebView,
        requestMediaCapturePermissionFor origin: WKSecurityOrigin,
        initiatedByFrame frame: WKFrameInfo,
        type: WKMediaCaptureType,
        decisionHandler: @escaping (WKPermissionDecision) -> Void
    ) {
        // Personel selfie ve barkod tarayıcı için kamera iznini onaylar
        decisionHandler(.grant)
    }

    // Native macOS Dialogs for JavaScript alerts
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = "HKN Portal"
        alert.informativeText = message
        alert.alertStyle = .informational
        alert.addButton(withTitle: "Tamam")
        alert.runModal()
        completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = "Onay Gerekiyor"
        alert.informativeText = message
        alert.alertStyle = .warning
        alert.addButton(withTitle: "Evet")
        alert.addButton(withTitle: "İptal")
        let response = alert.runModal()
        completionHandler(response == .alertFirstButtonReturn)
    }

    // MARK: - App Actions
    func reload() {
        webView.reload()
    }

    func reloadFromOrigin() {
        webView.reloadFromOrigin()
    }

    func goBack() {
        if webView.canGoBack {
            webView.goBack()
        }
    }

    func goForward() {
        if webView.canGoForward {
            webView.goForward()
        }
    }

    func zoomIn() {
        webView.pageZoom += 0.1
    }

    func zoomOut() {
        webView.pageZoom = max(0.6, webView.pageZoom - 0.1)
    }

    func resetZoom() {
        webView.pageZoom = 1.0
    }
}
