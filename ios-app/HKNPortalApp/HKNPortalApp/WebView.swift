//
//  WebView.swift
//  HKN Portal - Native WebKit Köprüsü
//

import SwiftUI
import WebKit

struct WebView: UIViewRepresentable {
    let url: URL
    @Binding var isLoading: Bool
    @Binding var progress: Double
    @Binding var canGoBack: Bool
    @Binding var errorMessage: String?
    
    let webViewCoordinator: Coordinator
    
    init(
        url: URL,
        isLoading: Binding<Bool>,
        progress: Binding<Double>,
        canGoBack: Binding<Bool>,
        errorMessage: Binding<String?>
    ) {
        self.url = url
        self._isLoading = isLoading
        self._progress = progress
        self._canGoBack = canGoBack
        self._errorMessage = errorMessage
        self.webViewCoordinator = Coordinator()
    }
    
    func makeCoordinator() -> Coordinator {
        webViewCoordinator
    }
    
    func makeUIView(context: Context) -> WKWebView {
        let preferences = WKWebpagePreferences()
        preferences.allowsContentJavaScript = true
        
        let configuration = WKWebViewConfiguration()
        configuration.defaultWebpagePreferences = preferences
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        
        // Kamera / Yüz Selfie / QR İzinleri İçin Script Enjeksiyonu
        let scriptSource = """
        (function() {
            var meta = document.querySelector('meta[name="viewport"]');
            if (!meta) {
                meta = document.createElement('meta');
                meta.name = 'viewport';
                document.head.appendChild(meta);
            }
            meta.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
        })();
        """
        let userScript = WKUserScript(source: scriptSource, injectionTime: .atDocumentEnd, forMainFrameOnly: true)
        configuration.userContentController.addUserScript(userScript)
        
        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.bounces = true
        
        // Siyah ekranı kesinlikle engelleyen Slate-50 arka planı
        webView.backgroundColor = UIColor(red: 248/255, green: 250/255, blue: 252/255, alpha: 1.0)
        webView.isOpaque = false
        
        // iPhone Safari User-Agent
        webView.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1 HKNPortalApp/1.0"
        
        // Pull to refresh (Aşağı çekip yenileme)
        let refreshControl = UIRefreshControl()
        refreshControl.tintColor = UIColor(red: 249/255, green: 115/255, blue: 22/255, alpha: 1.0) // Orange-500
        refreshControl.addTarget(context.coordinator, action: #selector(Coordinator.handleRefreshControl(sender:)), for: .valueChanged)
        webView.scrollView.refreshControl = refreshControl
        
        context.coordinator.parent = self
        context.coordinator.webView = webView
        context.coordinator.setupProgressObserver(for: webView)
        
        let request = URLRequest(url: url, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 25)
        webView.load(request)
        
        return webView
    }
    
    func updateUIView(_ uiView: WKWebView, context: Context) {
        context.coordinator.parent = self
    }
    
    class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        var parent: WebView?
        weak var webView: WKWebView?
        private var progressObservation: NSKeyValueObservation?
        
        func setupProgressObserver(for webView: WKWebView) {
            progressObservation = webView.observe(\.estimatedProgress, options: [.new]) { [weak self] webView, _ in
                DispatchQueue.main.async {
                    self?.parent?.progress = webView.estimatedProgress
                }
            }
        }
        
        @objc func handleRefreshControl(sender: UIRefreshControl) {
            webView?.reload()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
                sender.endRefreshing()
            }
        }
        
        func reload() {
            webView?.reload()
        }
        
        func goBack() {
            if webView?.canGoBack == true {
                webView?.goBack()
            }
        }
        
        // MARK: - WKNavigationDelegate
        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            DispatchQueue.main.async {
                self.parent?.isLoading = true
                self.parent?.errorMessage = nil
            }
        }
        
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            DispatchQueue.main.async {
                self.parent?.isLoading = false
                self.parent?.canGoBack = webView.canGoBack
                self.parent?.errorMessage = nil
            }
        }
        
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            let nsError = error as NSError
            if nsError.code == NSURLErrorCancelled {
                return
            }
            DispatchQueue.main.async {
                self.parent?.isLoading = false
                self.parent?.errorMessage = "Bağlantı kurulamadı: \(error.localizedDescription)"
            }
        }
        
        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            let nsError = error as NSError
            if nsError.code == NSURLErrorCancelled {
                return
            }
            DispatchQueue.main.async {
                self.parent?.isLoading = false
                self.parent?.errorMessage = error.localizedDescription
            }
        }
        
        // Özel linkler (tel:, mailto:, maps:) yerel iOS uygulamalarıyla açılır
        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url else {
                decisionHandler(.allow)
                return
            }
            
            let scheme = url.scheme?.lowercased() ?? ""
            if scheme == "tel" || scheme == "mailto" || scheme == "sms" || url.host == "maps.google.com" {
                if UIApplication.shared.canOpenURL(url) {
                    UIApplication.shared.open(url, options: [:], completionHandler: nil)
                    decisionHandler(.cancel)
                    return
                }
            }
            
            decisionHandler(.allow)
        }
        
        // MARK: - WKUIDelegate (Kamera / QR Kod ve Selfie Yoklama İzni)
        @available(iOS 15.0, *)
        func webView(
            _ webView: WKWebView,
            requestMediaCapturePermissionFor origin: WKSecurityOrigin,
            initiatedByFrame frame: WKFrameInfo,
            type: WKMediaCaptureType,
            decisionHandler: @escaping (WKPermissionDecision) -> Void
        ) {
            decisionHandler(.grant)
        }
    }
}
