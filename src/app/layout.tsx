import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Inter } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import "./globals.css";

const serif = Cormorant_Garamond({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-cormorant", display: "swap" });
const sans = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Closet Cellar", template: "%s · Closet Cellar" },
  description: "Closet Cellar quotes and renderings",
  icons: { icon: "/favicon.png", apple: "/favicon.png" },
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Closet Cellar", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#7b1c2e", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${serif.variable} ${sans.variable}`}>
      <body className="min-h-dvh antialiased"><NextIntlClientProvider>{children}</NextIntlClientProvider></body>
    </html>
  );
}
