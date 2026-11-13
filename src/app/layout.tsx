import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0E131F",
};

export const metadata: Metadata = {
  title: "HKN Otomotiv | Yedek Parça & Depo Yönetim Portalı",
  description: "HKN Otomotiv kurumsal yedek parça, barkodlu raf ve stok takip platformu.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "HKN Portal",
  },
  applicationName: "HKN Portal",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased font-sans selection:bg-slate-900 selection:text-white">
        {children}
      </body>
    </html>
  );
}
