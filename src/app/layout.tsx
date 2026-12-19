import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "cyrillic"] });

export const metadata: Metadata = {
  title: "Простір",
  description: "Особистий план витрат і контроль бюджету за періодами",
  // На iPhone «На початковий екран» відкриває сайт як окремий застосунок без панелей Safari.
  appleWebApp: { capable: true, title: "Простір", statusBarStyle: "black-translucent" },
};

// viewport-fit=cover: вміст під «чубчиком» і над смугою жестів iPhone, відступи — через env(safe-area-inset-*).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0E0F11",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
