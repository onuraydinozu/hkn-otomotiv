import Cocoa

final class AppDelegate: NSObject, NSApplicationDelegate {
    var window: NSWindow!
    var webViewController: WebViewController!

    func applicationDidFinishLaunching(_ notification: Notification) {
        setupMenu()
        setupWindow()
    }

    private func setupWindow() {
        let initialRect = NSRect(x: 0, y: 0, width: 1340, height: 860)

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

        window.title = "HKN Portal - Otomotiv ERP"
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.minSize = NSSize(width: 980, height: 620)
        window.backgroundColor = NSColor(red: 0.973, green: 0.980, blue: 0.988, alpha: 1.0)
        window.isMovableByWindowBackground = false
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

        appMenu.addItem(withTitle: "HKN Portal Hakkında", action: #selector(showAbout), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "HKN Portal'ı Gizle", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthersItem = appMenu.addItem(withTitle: "Diğerlerini Gizle", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthersItem.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(withTitle: "Tümünü Göster", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "HKN Portal'dan Çıkış", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        // 2. Dosya (File) Menu
        let fileMenuItem = NSMenuItem()
        mainMenu.addItem(fileMenuItem)
        let fileMenu = NSMenu(title: "Dosya")
        fileMenuItem.submenu = fileMenu
        fileMenu.addItem(withTitle: "Pencereyi Kapat", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")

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
        viewMenu.addItem(NSMenuItem.separator())
        viewMenu.addItem(withTitle: "Büyüt", action: #selector(handleZoomIn), keyEquivalent: "+")
        viewMenu.addItem(withTitle: "Küçült", action: #selector(handleZoomOut), keyEquivalent: "-")
        viewMenu.addItem(withTitle: "Varsayılan Boyut", action: #selector(handleResetZoom), keyEquivalent: "0")
        viewMenu.addItem(NSMenuItem.separator())
        viewMenu.addItem(withTitle: "Tam Ekran Yap", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")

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
        windowMenu.addItem(withTitle: "Yakınlaştır", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")

        NSApp.mainMenu = mainMenu
    }

    @objc private func showAbout() {
        let alert = NSAlert()
        alert.messageText = "HKN Portal - Otomotiv ERP"
        alert.informativeText = "Sürüm 1.0.0 (Native MacBook Sürümü)\nHKN Otomotiv Yedek Parça & Finans Yönetim Sistemi.\nApple Liquid Glass arayüz mimarisi ile derlenmiştir."
        alert.alertStyle = .informational
        alert.addButton(withTitle: "Tamam")
        alert.runModal()
    }

    @objc private func handleReload() {
        webViewController?.reload()
    }

    @objc private func handleHardReload() {
        webViewController?.reloadFromOrigin()
    }

    @objc private func handleGoBack() {
        webViewController?.goBack()
    }

    @objc private func handleGoForward() {
        webViewController?.goForward()
    }

    @objc private func handleZoomIn() {
        webViewController?.zoomIn()
    }

    @objc private func handleZoomOut() {
        webViewController?.zoomOut()
    }

    @objc private func handleResetZoom() {
        webViewController?.resetZoom()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        ServerManager.shared.terminate()
    }
}
