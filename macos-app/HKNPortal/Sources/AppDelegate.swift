import Cocoa

final class AppDelegate: NSObject, NSApplicationDelegate {
    var window: NSWindow!
    var webViewController: WebViewController!

    enum DeviceSize {
        case iphonePro     // 393 x 852 (iPhone 15/16/17 Pro)
        case iphoneProMax  // 430 x 932 (iPhone 15/16/17 Pro Max)
        case iphoneStandard// 390 x 844 (iPhone 14/15/16)
        case iphoneSE      // 375 x 667 (iPhone SE)

        var size: NSSize {
            switch self {
            case .iphonePro:      return NSSize(width: 393, height: 852)
            case .iphoneProMax:   return NSSize(width: 430, height: 932)
            case .iphoneStandard: return NSSize(width: 390, height: 844)
            case .iphoneSE:       return NSSize(width: 375, height: 667)
            }
        }

        var name: String {
            switch self {
            case .iphonePro:      return "iPhone 16/17 Pro (393 × 852)"
            case .iphoneProMax:   return "iPhone 16/17 Pro Max (430 × 932)"
            case .iphoneStandard: return "iPhone 15/16 (390 × 844)"
            case .iphoneSE:       return "iPhone SE (375 × 667)"
            }
        }
    }

    private var currentDevice: DeviceSize = .iphonePro
    private var isAlwaysOnTop = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        setupMenu()
        setupWindow()
    }

    private func setupWindow() {
        let size = currentDevice.size
        let initialRect = NSRect(x: 0, y: 0, width: size.width, height: size.height)

        window = NSWindow(
            contentRect: initialRect,
            styleMask: [
                .titled,
                .closable,
                .miniaturizable,
                .resizable,
                .fullSizeContentView
            ],
            backing: .buffered,
            defer: false
        )

        window.title = "HKN Portal - \(currentDevice.name)"
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.isOpaque = false
        window.backgroundColor = .clear
        window.hasShadow = true
        window.isMovableByWindowBackground = true

        // Gerçek iPhone köşe kavisleri (Titanium Çerçeve)
        if let contentView = window.contentView {
            contentView.wantsLayer = true
            contentView.layer?.cornerRadius = 48
            contentView.layer?.masksToBounds = true
            contentView.layer?.borderColor = NSColor.white.withAlphaComponent(0.2).cgColor
            contentView.layer?.borderWidth = 1.5
        }

        window.center()

        webViewController = WebViewController()
        window.contentViewController = webViewController

        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func setupMenu() {
        let mainMenu = NSMenu()

        // 1. HKN Portal Menu
        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu(title: "HKN Portal")
        appMenuItem.submenu = appMenu

        appMenu.addItem(withTitle: "HKN Portal iPhone Sürümü Hakkında", action: #selector(showAbout), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "HKN Portal'ı Gizle", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthersItem = appMenu.addItem(withTitle: "Diğerlerini Gizle", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthersItem.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(withTitle: "Tümünü Göster", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Çıkış Yap", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        // 2. Cihaz (iPhone Modelleri) Menu
        let deviceMenuItem = NSMenuItem()
        mainMenu.addItem(deviceMenuItem)
        let deviceMenu = NSMenu(title: "Cihaz")
        deviceMenuItem.submenu = deviceMenu

        deviceMenu.addItem(withTitle: "iPhone 16/17 Pro (393 × 852)", action: #selector(setIphonePro), keyEquivalent: "1")
        deviceMenu.addItem(withTitle: "iPhone 16/17 Pro Max (430 × 932)", action: #selector(setIphoneProMax), keyEquivalent: "2")
        deviceMenu.addItem(withTitle: "iPhone 15/16 Standart (390 × 844)", action: #selector(setIphoneStandard), keyEquivalent: "3")
        deviceMenu.addItem(withTitle: "iPhone SE Kompakt (375 × 667)", action: #selector(setIphoneSE), keyEquivalent: "4")
        deviceMenu.addItem(NSMenuItem.separator())
        deviceMenu.addItem(withTitle: "Dynamic Island / Çerçeveyi Aç/Kapat", action: #selector(toggleDynamicIsland), keyEquivalent: "d")
        deviceMenu.addItem(withTitle: "Her Zaman Üstte Tut", action: #selector(toggleAlwaysOnTop), keyEquivalent: "t")

        // 3. Düzen (Edit) Menu
        let editMenuItem = NSMenuItem()
        mainMenu.addItem(editMenuItem)
        let editMenu = NSMenu(title: "Düzen")
        editMenuItem.submenu = editMenu
        editMenu.addItem(withTitle: "Geri Al", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "Yinele", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(withTitle: "Kes", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Kopyala", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Yapıştır", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Tümünü Seç", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")

        // 4. Görünüm (View) Menu
        let viewMenuItem = NSMenuItem()
        mainMenu.addItem(viewMenuItem)
        let viewMenu = NSMenu(title: "Görünüm")
        viewMenuItem.submenu = viewMenu
        viewMenu.addItem(withTitle: "Yenile", action: #selector(handleReload), keyEquivalent: "r")
        let hardReload = viewMenu.addItem(withTitle: "Zorla Yenile (Önbelleksiz)", action: #selector(handleHardReload), keyEquivalent: "r")
        hardReload.keyEquivalentModifierMask = [.command, .shift]

        // 5. Gezinme (History) Menu
        let navMenuItem = NSMenuItem()
        mainMenu.addItem(navMenuItem)
        let navMenu = NSMenu(title: "Gezinme")
        navMenuItem.submenu = navMenu
        navMenu.addItem(withTitle: "Geri", action: #selector(handleGoBack), keyEquivalent: "[")
        navMenu.addItem(withTitle: "İleri", action: #selector(handleGoForward), keyEquivalent: "]")

        // 6. Pencere (Window) Menu
        let windowMenuItem = NSMenuItem()
        mainMenu.addItem(windowMenuItem)
        let windowMenu = NSMenu(title: "Pencere")
        windowMenuItem.submenu = windowMenu
        windowMenu.addItem(withTitle: "Simge Durumuna Küçült", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "Pencereyi Merkeze Al", action: #selector(centerWindow), keyEquivalent: "")

        NSApp.mainMenu = mainMenu
    }

    private func switchDevice(_ device: DeviceSize) {
        currentDevice = device
        let targetSize = device.size
        var currentFrame = window.frame
        let originX = currentFrame.origin.x + (currentFrame.width - targetSize.width) / 2
        let originY = currentFrame.origin.y + (currentFrame.height - targetSize.height) / 2

        currentFrame.origin = CGPoint(x: originX, y: originY)
        currentFrame.size = targetSize

        window.setFrame(currentFrame, display: true, animate: true)
        window.title = "HKN Portal - \(device.name)"
    }

    @objc private func setIphonePro() { switchDevice(.iphonePro) }
    @objc private func setIphoneProMax() { switchDevice(.iphoneProMax) }
    @objc private func setIphoneStandard() { switchDevice(.iphoneStandard) }
    @objc private func setIphoneSE() { switchDevice(.iphoneSE) }

    @objc private func toggleDynamicIsland() {
        webViewController?.toggleHardwareOverlays()
    }

    @objc private func toggleAlwaysOnTop() {
        isAlwaysOnTop.toggle()
        window.level = isAlwaysOnTop ? .floating : .normal
    }

    @objc private func centerWindow() {
        window.center()
    }

    @objc private func showAbout() {
        let alert = NSAlert()
        alert.messageText = "HKN Portal - iPhone Mobil Sürümü"
        alert.informativeText = "iPhone 16/17 Pro Donanım & Safari Emülasyonu.\nGerçek mobil dokunmatik deneyimi ve tam boyutlu mobil görünüm sunar."
        alert.alertStyle = .informational
        alert.addButton(withTitle: "Tamam")
        alert.runModal()
    }

    @objc private func handleReload() { webViewController?.reload() }
    @objc private func handleHardReload() { webViewController?.reloadFromOrigin() }
    @objc private func handleGoBack() { webViewController?.goBack() }
    @objc private func handleGoForward() { webViewController?.goForward() }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        ServerManager.shared.terminate()
    }
}
