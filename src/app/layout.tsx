import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CN Archive Vault — Güvenli Dijital Arşiv Portalı",
  description:
    "Kategorize edilmiş tasarım, vektör, PSD, 3D model, ses ve storyboard dosyaları için kart bilgisi gerektirmeyen güvenli Vercel arşiv portalı.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className="h-full antialiased dark">
      <body className="min-h-full flex flex-col bg-[#080a0f] text-slate-100 selection:bg-cyan-500/30 selection:text-cyan-200">
        {children}
      </body>
    </html>
  );
}
