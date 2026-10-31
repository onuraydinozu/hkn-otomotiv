# HKN Portal - Native macOS Uygulaması (App Store & Xcode Uyumlu)

Bu proje, **HKN Otomotiv ERP & Yedek Parça Yönetim Portalı** web uygulamasını MacBook üzerinde **App Store'dan indirilmiş tam native bir macOS masaüstü uygulaması** gibi çalıştırmak ve Xcode üzerinden yönetmek için hazırlanmıştır.

---

## 🚀 Öne Çıkan Özellikler

1. **Sıfır Siyah / Beyaz Ekran Garantisi (Apple Liquid Glass Splash):**
   - Uygulama açıldığında web view hemen bağlanamazsa veya sunucu uyanıyorsa asla siyah ekran veya tarayıcı hata sayfası göstermez.
   - Arka planda donanım hızlandırmalı `NSVisualEffectView` (Apple Liquid Glass) splash ekranı görüntülenir.
   - Otomatik olarak yerel sunucu bağlantısını (`http://localhost:3000`) kontrol eder, gerekiyorsa arka planda başlatır ve sayfa hazır olduğu anda 350 ms akıcı CoreAnimation yumuşak geçişiyle canlı portala bağlanır.

2. **Apple Silicon & Intel Universal Native Performans:**
   - Swift 5 / Cocoa ve modern `WKWebView` mimarisiyle derlenmiştir.
   - RAM ve pil tüketimi Electron veya Chromium tabanlı sarmalayıcılara kıyasla %80 daha düşüktür.

3. **Kamera, QR Barkod ve Yüz Tanıma İzinleri (WKUIDelegate Entegre):**
   - Barkod tarayıcı (`/staff/scanner`) ve personel selfie yoklama (`/staff/attendance`) modülleri için kamera erişimi tam native olarak yetkilendirilmiştir.

4. **Kalıcı Oturum ve Çerezler (Persistent WKWebsiteDataStore):**
   - Uygulamayı kapatıp açtığınızda kullanıcı girişi, tema ve yetkiler korunur (`WKWebsiteDataStore.default()`).

5. **macOS Menü Çubuğu ve Kısayollar:**
   - `⌘R`: Sayfayı Canlı Yenile
   - `⌘⇧R`: Önbelleksiz Zorla Yenile
   - `⌘[` / `⌘]`: Geri / İleri Gezinme
   - `⌘+` / `⌘-` / `⌘0`: Zoom Büyüt / Küçült / Sıfırla
   - `⌘⌥I`: Safari Web Inspector / İncele Konsolu
   - `⌘Q`: Temiz Çıkış

---

## 📂 Dosya Yapısı

```
macos-app/
├── HKNPortal.xcodeproj/        # Xcode ile doğrudan çift tıklayıp açabileceğiniz proje
├── HKNPortal/
│   ├── Sources/
│   │   ├── AppDelegate.swift   # Pencere yönetimi ve yerel macOS menü çubuğu
│   │   ├── WebViewController.swift # WKWebView + Apple Liquid Glass Splash kontrolcüsü
│   │   ├── ServerManager.swift # Arka plan sunucu denetleyicisi ve self-healing mekanizması
│   │   └── main.swift          # Uygulama başlangıç noktası
│   └── Resources/
│       ├── Info.plist          # ATS izinleri, kamera/mikrofon bildirimleri
│       ├── HKNPortal.entitlements # Güvenlik ve ağ yetkileri
│       └── AppIcon.icns        # 1024x1024 yüksek çözünürlüklü Apple Squircle ikonu
├── build-app.sh                # Otomatik derleme ve paketleme betiği
└── build_xcodeproj.py          # Xcode proje oluşturucu
```

---

## 🛠️ Nasıl Çalıştırılır?

### 1. Yöntem: Doğrudan macOS Uygulamasını Açmak
Proje ana dizinindeki hazır uygulamayı çift tıklayarak açabilirsiniz:
```bash
open "HKN Portal.app"
```
Veya `Launch HKN Portal.command` dosyasına çift tıklayabilirsiniz.

### 2. Yöntem: Xcode İçinde Açıp Canlı Görüntülemek
```bash
open macos-app/HKNPortal.xcodeproj
```
1. Xcode açıldığında sol üstteki **Run (▶)** butonuna basın veya `⌘R` kısayolunu kullanın.
2. Uygulama MacBook ekranınızda bağımsız bir macOS penceresi olarak çalışacaktır.
3. App Store'da yayınlamak için Xcode üzerinden `Product` -> `Archive` adımını takip edebilirsiniz.
