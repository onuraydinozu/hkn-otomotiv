#!/usr/bin/env bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_NAME="HKN Portal"
BUILD_DIR="$DIR/build"
APP_BUNDLE="$BUILD_DIR/$APP_NAME.app"
CONTENTS="$APP_BUNDLE/Contents"
MACOS_DIR="$CONTENTS/MacOS"
RESOURCES_DIR="$CONTENTS/Resources"

echo "========================================="
echo "   HKN Portal macOS Native App Builder   "
echo "========================================="

# 1. Klasörleri Temizle ve Oluştur
rm -rf "$APP_BUNDLE"
mkdir -p "$MACOS_DIR"
mkdir -p "$RESOURCES_DIR"

# 2. Swift Kaynak Kodlarını Derle (Native Apple Silicon & Intel Universal)
echo "[1/4] Swift kodları derleniyor..."
ARCH=$(uname -m)

swiftc \
    -O \
    -target "${ARCH}-apple-macos13.0" \
    -framework Cocoa \
    -framework WebKit \
    "$DIR/HKNPortal/Sources/ServerManager.swift" \
    "$DIR/HKNPortal/Sources/WebViewController.swift" \
    "$DIR/HKNPortal/Sources/AppDelegate.swift" \
    "$DIR/HKNPortal/Sources/main.swift" \
    -o "$MACOS_DIR/$APP_NAME"

chmod +x "$MACOS_DIR/$APP_NAME"

# 3. Info.plist ve İkonları Pakete Kopyala
echo "[2/4] Info.plist ve AppIcon kaynakları yerleştiriliyor..."
cp "$DIR/HKNPortal/Resources/Info.plist" "$CONTENTS/Info.plist"
cp "$DIR/HKNPortal/Resources/AppIcon.icns" "$RESOURCES_DIR/AppIcon.icns"
cp "$DIR/HKNPortal/Resources/HKNPortal.entitlements" "$RESOURCES_DIR/HKNPortal.entitlements"

# PkgInfo dosyası (Apple Standardı)
echo -n "APPL????" > "$CONTENTS/PkgInfo"

# 4. Ad-Hoc Kod İmzası Uygula (macOS Gatekeeper Onayı)
echo "[3/4] Güvenlik imzası uygulanıyor (Ad-Hoc Signing)..."
codesign --force --deep --sign - "$APP_BUNDLE"

# 5. Kolay Erişim İçin Proje Ana Dizinine Kopyala
ROOT_APP_DEST="/Users/onuraydin/.gemini/antigravity/scratch/hkn-otomotiv-guncel/$APP_NAME.app"
rm -rf "$ROOT_APP_DEST"
cp -R "$APP_BUNDLE" "$ROOT_APP_DEST"

echo "[4/4] Tamamlandı!"
echo "Uygulama başarıyla oluşturuldu:"
echo " -> $APP_BUNDLE"
echo " -> $ROOT_APP_DEST"
echo "========================================="
