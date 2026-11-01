//
//  ContentView.swift
//  HKN Portal - iPhone & iPad Ana Görünüm
//

import SwiftUI

struct ContentView: View {
    // MacBook yerel Next.js sunucu adresi (iOS Simulator Mac host port 3000'e doğrudan bağlanır)
    @AppStorage("hkn_portal_url") private var savedURL: String = "http://localhost:3000"
    
    @State private var isLoading = true
    @State private var progress: Double = 0.0
    @State private var canGoBack = false
    @State private var errorMessage: String? = nil
    
    @State private var isShowingSettings = false
    @State private var tempURL: String = ""
    @State private var retryTimer: Timer? = nil

    private var currentURL: URL {
        URL(string: savedURL) ?? URL(string: "http://localhost:3000")!
    }
    
    // WebView örneği
    private var webView: WebView {
        WebView(
            url: currentURL,
            isLoading: $isLoading,
            progress: $progress,
            canGoBack: $canGoBack,
            errorMessage: $errorMessage
        )
    }
    
    var body: some View {
        ZStack {
            // Modern Slate-50 Zemin Rengi (Siyah ekranı kesinlikle engeller)
            Color(red: 248/255, green: 250/255, blue: 252/255)
                .ignoresSafeArea()
            
            VStack(spacing: 0) {
                // Apple Liquid Glass Üst Navigasyon Çubuğu
                HStack(spacing: 12) {
                    // Logo Badge
                    HStack(spacing: 8) {
                        ZStack {
                            RoundedRectangle(cornerRadius: 10, style: .continuous)
                                .fill(
                                    LinearGradient(
                                        colors: [
                                            Color(red: 249/255, green: 115/255, blue: 22/255), // orange-500
                                            Color(red: 245/255, green: 158/255, blue: 11/255), // amber-500
                                            Color(red: 244/255, green: 63/255, blue: 94/255)   // rose-500
                                        ],
                                        startPoint: .topLeading,
                                        endPoint: .bottomTrailing
                                    )
                                )
                                .frame(width: 32, height: 32)
                                .shadow(color: Color.orange.opacity(0.35), radius: 6, x: 0, y: 3)
                            
                            Image(systemName: "wrench.and.screwdriver.fill")
                                .font(.system(size: 14, weight: .bold))
                                .foregroundColor(.white)
                        }
                        
                        VStack(alignment: .leading, spacing: 1) {
                            HStack(spacing: 4) {
                                Text("HKN")
                                    .font(.system(size: 15, weight: .black, design: .rounded))
                                    .foregroundColor(Color(red: 15/255, green: 23/255, blue: 42/255))
                                
                                Text("PORTAL")
                                    .font(.system(size: 15, weight: .black, design: .rounded))
                                    .foregroundColor(Color(red: 249/255, green: 115/255, blue: 22/255))
                            }
                            
                            HStack(spacing: 3) {
                                Circle()
                                    .fill(Color(red: 16/255, green: 185/255, blue: 129/255))
                                    .frame(width: 5, height: 5)
                                Text("CANLI İPHONE")
                                    .font(.system(size: 8.5, weight: .heavy))
                                    .foregroundColor(Color.secondary)
                            }
                        }
                    }
                    
                    Spacer()
                    
                    // Geri, Yenile ve Ayarlar Butonları
                    HStack(spacing: 8) {
                        if canGoBack {
                            Button(action: {
                                webView.webViewCoordinator.goBack()
                            }) {
                                Image(systemName: "chevron.left")
                                    .font(.system(size: 13, weight: .bold))
                                    .foregroundColor(Color(red: 30/255, green: 41/255, blue: 59/255))
                                    .frame(width: 32, height: 32)
                                    .background(Color.black.opacity(0.04))
                                    .clipShape(Circle())
                            }
                        }
                        
                        Button(action: {
                            errorMessage = nil
                            webView.webViewCoordinator.reload()
                        }) {
                            Image(systemName: "arrow.clockwise")
                                .font(.system(size: 13, weight: .bold))
                                .foregroundColor(Color(red: 30/255, green: 41/255, blue: 59/255))
                                .frame(width: 32, height: 32)
                                .background(Color.black.opacity(0.04))
                                .clipShape(Circle())
                        }
                        
                        Button(action: {
                            tempURL = savedURL
                            isShowingSettings = true
                        }) {
                            Image(systemName: "slider.horizontal.3")
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundColor(Color(red: 100/255, green: 116/255, blue: 139/255))
                                .frame(width: 32, height: 32)
                                .background(Color.black.opacity(0.04))
                                .clipShape(Circle())
                        }
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 8)
                .background(Color.white.opacity(0.85))
                .overlay(
                    Divider()
                        .background(Color.black.opacity(0.06)),
                    alignment: .bottom
                )
                
                // Yüklenme İlerleme Çubuğu
                if isLoading && progress < 1.0 {
                    ProgressView(value: progress)
                        .progressViewStyle(LinearProgressViewStyle(tint: Color(red: 249/255, green: 115/255, blue: 22/255)))
                        .frame(height: 2.5)
                }
                
                // Web Arayüzü veya Canlı Bağlantı Bekleme Kartı
                if let error = errorMessage {
                    VStack(spacing: 20) {
                        Spacer()
                        
                        ZStack {
                            Circle()
                                .fill(Color.orange.opacity(0.12))
                                .frame(width: 90, height: 90)
                            
                            Image(systemName: "antenna.radiowaves.left.and.right")
                                .font(.system(size: 38, weight: .semibold))
                                .foregroundColor(Color(red: 249/255, green: 115/255, blue: 22/255))
                        }
                        
                        VStack(spacing: 6) {
                            Text("Yerel Sunucu Bağlantısı Bekleniyor")
                                .font(.system(size: 17, weight: .bold))
                                .foregroundColor(Color(red: 15/255, green: 23/255, blue: 42/255))
                            
                            Text("MacBook üzerindeki HKN Portal sunucusuna bağlanılıyor (\(savedURL))...")
                                .font(.system(size: 13, weight: .medium))
                                .foregroundColor(Color.secondary)
                                .multilineTextAlignment(.center)
                                .padding(.horizontal, 32)
                        }
                        
                        Button(action: {
                            errorMessage = nil
                            webView.webViewCoordinator.reload()
                        }) {
                            HStack(spacing: 8) {
                                Image(systemName: "arrow.clockwise")
                                    .font(.system(size: 14, weight: .bold))
                                Text("Yeniden Bağlan")
                                    .font(.system(size: 14, weight: .bold))
                            }
                            .foregroundColor(.white)
                            .padding(.horizontal, 24)
                            .padding(.vertical, 12)
                            .background(
                                LinearGradient(
                                    colors: [
                                        Color(red: 249/255, green: 115/255, blue: 22/255),
                                        Color(red: 234/255, green: 88/255, blue: 12/255)
                                    ],
                                    startPoint: .top,
                                    endPoint: .bottom
                                )
                            )
                            .cornerRadius(14)
                            .shadow(color: Color.orange.opacity(0.35), radius: 8, x: 0, y: 4)
                        }
                        
                        Text("Not: Sunucu açıldığında bu ekran otomatik olarak canlı arayüze geçecektir.")
                            .font(.system(size: 11))
                            .foregroundColor(Color.gray.opacity(0.8))
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 40)
                        
                        Spacer()
                    }
                    .onAppear {
                        startAutoRetry()
                    }
                    .onDisappear {
                        retryTimer?.invalidate()
                    }
                } else {
                    webView
                        .edgesIgnoringSafeArea(.bottom)
                }
            }
        }
        .sheet(isPresented: $isShowingSettings) {
            NavigationView {
                Form {
                    Section(header: Text("Sunucu Adresi")) {
                        TextField("http://localhost:3000", text: $tempURL)
                            .autocapitalization(.none)
                            .disableAutocorrection(true)
                            .keyboardType(.URL)
                        
                        Button("Varsayılana Sıfırla (localhost:3000)") {
                            tempURL = "http://localhost:3000"
                        }
                    }
                    
                    Section(header: Text("Bilgi")) {
                        Text("Xcode iOS Simulator, MacBook üzerindeki yerel sunucuya doğrudan localhost:3000 üzerinden erişir.")
                            .font(.footnote)
                            .foregroundColor(.secondary)
                    }
                }
                .navigationTitle("Bağlantı Ayarı")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("İptal") { isShowingSettings = false }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Kaydet") {
                            savedURL = tempURL.trimmingCharacters(in: .whitespacesAndNewlines)
                            isShowingSettings = false
                            errorMessage = nil
                            webView.webViewCoordinator.reload()
                        }
                    }
                }
            }
        }
    }
    
    private func startAutoRetry() {
        retryTimer?.invalidate()
        retryTimer = Timer.scheduledTimer(withTimeInterval: 2.5, repeats: true) { _ in
            if errorMessage != nil {
                errorMessage = nil
                webView.webViewCoordinator.reload()
            }
        }
    }
}

#Preview {
    ContentView()
}
