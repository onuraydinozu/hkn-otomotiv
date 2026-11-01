#!/usr/bin/env bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_PATH="$DIR/ios-app/HKNPortalApp/HKNPortalApp.xcodeproj"
APP_PATH="$DIR/ios-app/HKNPortalApp/build/Build/Products/Debug-iphonesimulator/HKNPortalApp.app"

echo "📱 HKN Portal iOS Simülatör Başlatılıyor..."

# Xcode projesini aç
open "$PROJECT_PATH"

# Device Hub / Simulator uygulamasını öne getir
if [ -d "/Applications/Xcode.app/Contents/Applications/DeviceHub.app" ]; then
    open "/Applications/Xcode.app/Contents/Applications/DeviceHub.app"
fi

# iPhone 17 simülatörünü kontrol et
xcrun simctl bootstatus booted -b 2>/dev/null || xcrun simctl boot "iPhone 17" 2>/dev/null || true

# Uygulamayı yükle ve başlat
if [ -d "$APP_PATH" ]; then
    xcrun simctl install booted "$APP_PATH" 2>/dev/null || true
    xcrun simctl launch booted com.hkn.portal
    echo "✅ HKN Portal iPhone 17 üzerinde başarıyla açıldı!"
else
    echo "⚠️ Xcode üzerinden Run (⌘R) tuşuna basarak başlatabilirsiniz."
fi
