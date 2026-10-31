import Cocoa
import WebKit

final class WebViewController: NSViewController, WKNavigationDelegate, WKUIDelegate {
    private var webView: WKWebView!
    private var splashView: NSVisualEffectView!
    private var spinner: NSProgressIndicator!
    private var statusLabel: NSTextField!
    private var retryButton: NSButton!

    // iPhone Hardware Elements
    private var dynamicIslandContainer: NSView!
    private var timeLabel: NSTextField!
    private var homeIndicator: NSView!
    private var isHardwareOverlaysVisible = true

    private var hasLoadedOnce = false
    private var clockTimer: Timer?

    override func loadView() {
        let container = NSView(frame: NSRect(x: 0, y: 0, width: 393, height: 852))
        container.wantsLayer = true
        container.layer?.backgroundColor = NSColor(red: 0.08, green: 0.09, blue: 0.11, alpha: 1.0).cgColor // iPhone Titanium Dark
        self.view = container

        setupWebView()
        setupHardwareOverlays()
        setupSplashView()
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        startConnectionFlow()
        startClockTimer()
    }

    deinit {
        clockTimer?.invalidate()
    }

    // MARK: - WKWebView Setup (iPhone Safari Emulation)
    private func setupWebView() {
        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.websiteDataStore = WKWebsiteDataStore.default()
        config.allowsAirPlayForMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        // iPhone Viewport & Safe Area Script Injection
        let viewportScriptSource = """
        (function() {
            var meta = document.querySelector('meta[name="viewport"]');
            if (!meta) {
                meta = document.createElement('meta');
                meta.name = 'viewport';
                document.head.appendChild(meta);
            }
            meta.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';

            // Top padding for iPhone Dynamic Island if needed
            document.documentElement.style.setProperty('--sat', '48px');
            document.documentElement.style.setProperty('--sab', '24px');
        })();
        """
        let userScript = WKUserScript(
            source: viewportScriptSource,
            injectionTime: .atDocumentEnd,
            forMainFrameOnly: true
        )
        config.userContentController.addUserScript(userScript)

        webView = WKWebView(frame: view.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        webView.uiDelegate = self

        // Gerçek iPhone iOS 17.5 Safari User-Agent
        webView.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1 HKNPortalApp/1.0"

        // Siyah ekranı engelleyen ayarlar
        webView.setValue(false, forKey: "drawsBackground")
        webView.alphaValue = 0.0
        webView.wantsLayer = true
        webView.layer?.cornerRadius = 44
        webView.layer?.masksToBounds = true

        view.addSubview(webView)
    }

    // MARK: - iPhone Hardware Overlays (Dynamic Island & Home Indicator)
    private func setupHardwareOverlays() {
        // 1. Dynamic Island Container
        dynamicIslandContainer = PassthroughView()
        dynamicIslandContainer.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(dynamicIslandContainer)

        // Status Time (Sol Üst)
        timeLabel = NSTextField(labelWithString: "09:41")
        timeLabel.translatesAutoresizingMaskIntoConstraints = false
        timeLabel.font = NSFont.systemFont(ofSize: 13, weight: .semibold)
        timeLabel.textColor = .white
        updateClock()
        dynamicIslandContainer.addSubview(timeLabel)

        // Dynamic Island Pill
        let islandPill = NSView()
        islandPill.translatesAutoresizingMaskIntoConstraints = false
        islandPill.wantsLayer = true
        islandPill.layer?.backgroundColor = NSColor.black.cgColor
        islandPill.layer?.cornerRadius = 17
        islandPill.layer?.borderColor = NSColor.white.withAlphaComponent(0.12).cgColor
        islandPill.layer?.borderWidth = 1
        dynamicIslandContainer.addSubview(islandPill)

        // Camera lens dot inside Dynamic Island
        let cameraDot = NSView()
        cameraDot.translatesAutoresizingMaskIntoConstraints = false
        cameraDot.wantsLayer = true
        cameraDot.layer?.backgroundColor = NSColor(red: 0.1, green: 0.1, blue: 0.18, alpha: 1.0).cgColor
        cameraDot.layer?.cornerRadius = 5.5
        islandPill.addSubview(cameraDot)

        // Status Icons (Sağ Üst: 5G, Wi-Fi, Battery)
        let statusStack = NSStackView()
        statusStack.translatesAutoresizingMaskIntoConstraints = false
        statusStack.orientation = .horizontal
        statusStack.spacing = 5
        statusStack.alignment = .centerY

        if let wifiIcon = NSImage(systemSymbolName: "wifi", accessibilityDescription: nil) {
            let conf = NSImage.SymbolConfiguration(pointSize: 11, weight: .semibold)
            let iv = NSImageView(image: wifiIcon.withSymbolConfiguration(conf) ?? wifiIcon)
            iv.contentTintColor = .white
            statusStack.addArrangedSubview(iv)
        }

        if let batIcon = NSImage(systemSymbolName: "battery.100", accessibilityDescription: nil) {
            let conf = NSImage.SymbolConfiguration(pointSize: 13, weight: .semibold)
            let iv = NSImageView(image: batIcon.withSymbolConfiguration(conf) ?? batIcon)
            iv.contentTintColor = .white
            statusStack.addArrangedSubview(iv)
        }

        dynamicIslandContainer.addSubview(statusStack)

        // 2. Home Indicator Bar (Alt Çizgi)
        homeIndicator = PassthroughView()
        homeIndicator.translatesAutoresizingMaskIntoConstraints = false
        homeIndicator.wantsLayer = true
        homeIndicator.layer?.backgroundColor = NSColor.white.withAlphaComponent(0.45).cgColor
        homeIndicator.layer?.cornerRadius = 2.5
        view.addSubview(homeIndicator)

        NSLayoutConstraint.activate([
            dynamicIslandContainer.topAnchor.constraint(equalTo: view.topAnchor),
            dynamicIslandContainer.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            dynamicIslandContainer.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            dynamicIslandContainer.heightAnchor.constraint(equalToConstant: 48),

            timeLabel.leadingAnchor.constraint(equalTo: dynamicIslandContainer.leadingAnchor, constant: 28),
            timeLabel.centerYAnchor.constraint(equalTo: dynamicIslandContainer.centerYAnchor, constant: 1),

            islandPill.centerXAnchor.constraint(equalTo: dynamicIslandContainer.centerXAnchor),
            islandPill.topAnchor.constraint(equalTo: dynamicIslandContainer.topAnchor, constant: 10),
            islandPill.widthAnchor.constraint(equalToConstant: 120),
            islandPill.heightAnchor.constraint(equalToConstant: 34),

            cameraDot.trailingAnchor.constraint(equalTo: islandPill.trailingAnchor, constant: -12),
            cameraDot.centerYAnchor.constraint(equalTo: islandPill.centerYAnchor),
            cameraDot.widthAnchor.constraint(equalToConstant: 11),
            cameraDot.heightAnchor.constraint(equalToConstant: 11),

            statusStack.trailingAnchor.constraint(equalTo: dynamicIslandContainer.trailingAnchor, constant: -24),
            statusStack.centerYAnchor.constraint(equalTo: dynamicIslandContainer.centerYAnchor, constant: 1),

            homeIndicator.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            homeIndicator.bottomAnchor.constraint(equalTo: view.bottomAnchor, constant: -8),
            homeIndicator.widthAnchor.constraint(equalToConstant: 134),
            homeIndicator.heightAnchor.constraint(equalToConstant: 5),
        ])
    }

    private func startClockTimer() {
        clockTimer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] _ in
            self?.updateClock()
        }
    }

    private func updateClock() {
        let formatter = DateFormatter()
        formatter.dateFormat = "HH:mm"
        timeLabel?.stringValue = formatter.string(from: Date())
    }

    func toggleHardwareOverlays() {
        isHardwareOverlaysVisible.toggle()
        dynamicIslandContainer.isHidden = !isHardwareOverlaysVisible
        homeIndicator.isHidden = !isHardwareOverlaysVisible
    }

    // MARK: - Apple Liquid Glass Splash / Loading Screen (iPhone Boyutlu)
    private func setupSplashView() {
        splashView = NSVisualEffectView(frame: view.bounds)
        splashView.autoresizingMask = [.width, .height]
        splashView.material = .underWindowBackground
        splashView.blendingMode = .behindWindow
        splashView.state = .active
        splashView.wantsLayer = true
        splashView.layer?.cornerRadius = 44
        splashView.layer?.masksToBounds = true

        let centerBox = NSView()
        centerBox.translatesAutoresizingMaskIntoConstraints = false
        splashView.addSubview(centerBox)

        // 1. Apple Squircle Gradient Badge Icon
        let iconBadge = NSView()
        iconBadge.translatesAutoresizingMaskIntoConstraints = false
        iconBadge.wantsLayer = true
        iconBadge.layer?.cornerRadius = 24
        iconBadge.layer?.masksToBounds = false
        iconBadge.layer?.shadowColor = NSColor(red: 0.97, green: 0.45, blue: 0.09, alpha: 0.45).cgColor
        iconBadge.layer?.shadowOffset = CGSize(width: 0, height: -6)
        iconBadge.layer?.shadowRadius = 20
        iconBadge.layer?.shadowOpacity = 1.0

        let gradientLayer = CAGradientLayer()
        gradientLayer.colors = [
            NSColor(red: 0.98, green: 0.45, blue: 0.09, alpha: 1.0).cgColor,
            NSColor(red: 0.96, green: 0.62, blue: 0.04, alpha: 1.0).cgColor,
            NSColor(red: 0.96, green: 0.25, blue: 0.37, alpha: 1.0).cgColor
        ]
        gradientLayer.startPoint = CGPoint(x: 0, y: 0)
        gradientLayer.endPoint = CGPoint(x: 1, y: 1)
        gradientLayer.cornerRadius = 24
        iconBadge.layer?.addSublayer(gradientLayer)

        let wrenchImageView = NSImageView()
        wrenchImageView.translatesAutoresizingMaskIntoConstraints = false
        if let icon = NSImage(systemSymbolName: "wrench.and.screwdriver.fill", accessibilityDescription: nil) ??
                      NSImage(systemSymbolName: "wrench.fill", accessibilityDescription: nil) {
            let conf = NSImage.SymbolConfiguration(pointSize: 36, weight: .bold)
            wrenchImageView.image = icon.withSymbolConfiguration(conf)
            wrenchImageView.contentTintColor = .white
        }
        iconBadge.addSubview(wrenchImageView)

        // 2. Title Typography
        let titleLabel = NSTextField(labelWithString: "HKN PORTAL")
        titleLabel.translatesAutoresizingMaskIntoConstraints = false
        titleLabel.font = NSFont.systemFont(ofSize: 19, weight: .heavy)
        titleLabel.textColor = NSColor(red: 0.09, green: 0.12, blue: 0.17, alpha: 1.0)
        titleLabel.alignment = .center

        let subtitleLabel = NSTextField(labelWithString: "iPhone Mobil Terminal Görünümü")
        subtitleLabel.translatesAutoresizingMaskIntoConstraints = false
        subtitleLabel.font = NSFont.systemFont(ofSize: 11.5, weight: .semibold)
        subtitleLabel.textColor = NSColor.secondaryLabelColor
        subtitleLabel.alignment = .center

        // 3. Apple Liquid Glass Pill Badge
        let pillBadge = NSView()
        pillBadge.translatesAutoresizingMaskIntoConstraints = false
        pillBadge.wantsLayer = true
        pillBadge.layer?.cornerRadius = 11
        pillBadge.layer?.backgroundColor = NSColor.white.withAlphaComponent(0.85).cgColor
        pillBadge.layer?.borderColor = NSColor.black.withAlphaComponent(0.08).cgColor
        pillBadge.layer?.borderWidth = 1

        let pulseDot = NSView()
        pulseDot.translatesAutoresizingMaskIntoConstraints = false
        pulseDot.wantsLayer = true
        pulseDot.layer?.cornerRadius = 3.5
        pulseDot.layer?.backgroundColor = NSColor(red: 0.06, green: 0.73, blue: 0.51, alpha: 1.0).cgColor

        let pillText = NSTextField(labelWithString: "iPHONE CANLI SİSTEM")
        pillText.translatesAutoresizingMaskIntoConstraints = false
        pillText.font = NSFont.monospacedSystemFont(ofSize: 9.5, weight: .black)
        pillText.textColor = NSColor(red: 0.06, green: 0.45, blue: 0.32, alpha: 1.0)

        pillBadge.addSubview(pulseDot)
        pillBadge.addSubview(pillText)

        // 4. Progress Spinner & Status
        spinner = NSProgressIndicator()
        spinner.translatesAutoresizingMaskIntoConstraints = false
        spinner.style = .spinning
        spinner.controlSize = .small
        spinner.startAnimation(nil)

        statusLabel = NSTextField(labelWithString: "iPhone arayüzü bağlanıyor...")
        statusLabel.translatesAutoresizingMaskIntoConstraints = false
        statusLabel.font = NSFont.systemFont(ofSize: 11, weight: .semibold)
        statusLabel.textColor = NSColor(red: 0.35, green: 0.40, blue: 0.48, alpha: 1.0)
        statusLabel.alignment = .center

        retryButton = NSButton(title: "Yeniden Bağlan", target: self, action: #selector(handleRetryClicked))
        retryButton.translatesAutoresizingMaskIntoConstraints = false
        retryButton.bezelStyle = .rounded
        retryButton.controlSize = .small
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
            centerBox.centerYAnchor.constraint(equalTo: splashView.centerYAnchor, constant: -16),
            centerBox.widthAnchor.constraint(equalToConstant: 300),

            iconBadge.topAnchor.constraint(equalTo: centerBox.topAnchor),
            iconBadge.centerXAnchor.constraint(equalTo: centerBox.centerXAnchor),
            iconBadge.widthAnchor.constraint(equalToConstant: 80),
            iconBadge.heightAnchor.constraint(equalToConstant: 80),

            wrenchImageView.centerXAnchor.constraint(equalTo: iconBadge.centerXAnchor),
            wrenchImageView.centerYAnchor.constraint(equalTo: iconBadge.centerYAnchor),

            titleLabel.topAnchor.constraint(equalTo: iconBadge.bottomAnchor, constant: 14),
            titleLabel.centerXAnchor.constraint(equalTo: centerBox.centerXAnchor),

            subtitleLabel.topAnchor.constraint(equalTo: titleLabel.bottomAnchor, constant: 3),
            subtitleLabel.centerXAnchor.constraint(equalTo: centerBox.centerXAnchor),

            pillBadge.topAnchor.constraint(equalTo: subtitleLabel.bottomAnchor, constant: 12),
            pillBadge.centerXAnchor.constraint(equalTo: centerBox.centerXAnchor),
            pillBadge.heightAnchor.constraint(equalToConstant: 22),

            pulseDot.leadingAnchor.constraint(equalTo: pillBadge.leadingAnchor, constant: 8),
            pulseDot.centerYAnchor.constraint(equalTo: pillBadge.centerYAnchor),
            pulseDot.widthAnchor.constraint(equalToConstant: 7),
            pulseDot.heightAnchor.constraint(equalToConstant: 7),

            pillText.leadingAnchor.constraint(equalTo: pulseDot.trailingAnchor, constant: 5),
            pillText.trailingAnchor.constraint(equalTo: pillBadge.trailingAnchor, constant: -8),
            pillText.centerYAnchor.constraint(equalTo: pillBadge.centerYAnchor),

            spinner.topAnchor.constraint(equalTo: pillBadge.bottomAnchor, constant: 20),
            spinner.centerXAnchor.constraint(equalTo: centerBox.centerXAnchor),

            statusLabel.topAnchor.constraint(equalTo: spinner.bottomAnchor, constant: 8),
            statusLabel.leadingAnchor.constraint(equalTo: centerBox.leadingAnchor, constant: 12),
            statusLabel.trailingAnchor.constraint(equalTo: centerBox.trailingAnchor, constant: -12),

            retryButton.topAnchor.constraint(equalTo: statusLabel.bottomAnchor, constant: 12),
            retryButton.centerXAnchor.constraint(equalTo: centerBox.centerXAnchor),
            retryButton.bottomAnchor.constraint(equalTo: centerBox.bottomAnchor)
        ])

        view.addSubview(splashView)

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
        statusLabel.stringValue = "Canlı iPhone Görünümü Yükleniyor..."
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
        statusLabel.stringValue = "Bağlantı hatası: \(error.localizedDescription)"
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
        decisionHandler(.grant)
    }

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
}

// Clicks pass through Dynamic Island / Home Indicator into the webview underneath
final class PassthroughView: NSView {
    override func hitTest(_ point: NSPoint) -> NSView? {
        return nil
    }
}
