import Cocoa

func generateMasterIcon() -> NSImage {
    let size = CGSize(width: 1024, height: 1024)
    let image = NSImage(size: size)
    image.lockFocus()

    guard let ctx = NSGraphicsContext.current?.cgContext else {
        exit(1)
    }

    ctx.clear(CGRect(origin: .zero, size: size))

    // macOS Apple Icon Squircle
    let rect = CGRect(x: 100, y: 100, width: 824, height: 824)
    let path = CGPath(roundedRect: rect, cornerWidth: 195, cornerHeight: 195, transform: nil)

    // Soft Ambient Shadow under Squircle
    ctx.saveGState()
    ctx.setShadow(
        offset: CGSize(width: 0, height: -28),
        blur: 56,
        color: NSColor(red: 0.95, green: 0.35, blue: 0.1, alpha: 0.45).cgColor
    )
    ctx.addPath(path)
    ctx.setFillColor(NSColor(red: 0.98, green: 0.45, blue: 0.09, alpha: 1.0).cgColor)
    ctx.fillPath()
    ctx.restoreGState()

    // Vibrant Orange -> Amber -> Rose Gradient
    ctx.saveGState()
    ctx.addPath(path)
    ctx.clip()

    let colors = [
        NSColor(red: 0.98, green: 0.45, blue: 0.09, alpha: 1.0).cgColor, // #F97316
        NSColor(red: 0.96, green: 0.62, blue: 0.04, alpha: 1.0).cgColor, // #F59E0B
        NSColor(red: 0.96, green: 0.25, blue: 0.37, alpha: 1.0).cgColor  // #F43F5E
    ] as CFArray

    let colorSpace = CGColorSpaceCreateDeviceRGB()
    if let gradient = CGGradient(colorsSpace: colorSpace, colors: colors, locations: [0.0, 0.45, 1.0]) {
        ctx.drawLinearGradient(
            gradient,
            start: CGPoint(x: 100, y: 100),
            end: CGPoint(x: 924, y: 924),
            options: []
        )
    }

    // Apple Liquid Top Sheen / Highlight
    let glossColors = [
        NSColor.white.withAlphaComponent(0.38).cgColor,
        NSColor.white.withAlphaComponent(0.0).cgColor
    ] as CFArray
    if let glossGradient = CGGradient(colorsSpace: colorSpace, colors: glossColors, locations: [0.0, 1.0]) {
        ctx.drawLinearGradient(
            glossGradient,
            start: CGPoint(x: 512, y: 924),
            end: CGPoint(x: 512, y: 480),
            options: []
        )
    }

    // Elegant Inner Border
    ctx.addPath(path)
    ctx.setLineWidth(10)
    ctx.setStrokeColor(NSColor.white.withAlphaComponent(0.35).cgColor)
    ctx.strokePath()

    ctx.restoreGState()

    // Center Tool / Wrench Symbol
    let symbolName = "wrench.and.screwdriver.fill"
    if let wrench = NSImage(systemSymbolName: symbolName, accessibilityDescription: nil) ??
                    NSImage(systemSymbolName: "wrench.fill", accessibilityDescription: nil) {
        let config = NSImage.SymbolConfiguration(pointSize: 410, weight: .bold)
        let configured = wrench.withSymbolConfiguration(config) ?? wrench

        ctx.saveGState()
        ctx.setShadow(
            offset: CGSize(width: 0, height: -14),
            blur: 28,
            color: NSColor.black.withAlphaComponent(0.32).cgColor
        )
        let iconRect = CGRect(x: 236, y: 236, width: 552, height: 552)
        configured.draw(in: iconRect, from: .zero, operation: .sourceOver, fraction: 1.0)
        ctx.restoreGState()
    }

    image.unlockFocus()
    return image
}

let master = generateMasterIcon()
let fileManager = FileManager.default
let iconsetDir = "AppIcon.iconset"
try? fileManager.removeItem(atPath: iconsetDir)
try? fileManager.createDirectory(atPath: iconsetDir, withIntermediateDirectories: true)

let sizes: [(String, Int)] = [
    ("icon_16x16.png", 16),
    ("icon_16x16@2x.png", 32),
    ("icon_32x32.png", 32),
    ("icon_32x32@2x.png", 64),
    ("icon_128x128.png", 128),
    ("icon_128x128@2x.png", 256),
    ("icon_256x256.png", 256),
    ("icon_256x256@2x.png", 512),
    ("icon_512x512.png", 512),
    ("icon_512x512@2x.png", 1024),
]

for (name, px) in sizes {
    let resized = NSImage(size: NSSize(width: px, height: px))
    resized.lockFocus()
    master.draw(
        in: NSRect(x: 0, y: 0, width: px, height: px),
        from: NSRect(x: 0, y: 0, width: 1024, height: 1024),
        operation: .copy,
        fraction: 1.0
    )
    resized.unlockFocus()

    if let tiff = resized.tiffRepresentation,
       let rep = NSBitmapImageRep(data: tiff),
       let png = rep.representation(using: .png, properties: [:]) {
        let destPath = "\(iconsetDir)/\(name)"
        try? png.write(to: URL(fileURLWithPath: destPath))
    }
}

print("Iconset created successfully.")
