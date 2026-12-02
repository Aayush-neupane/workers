import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque,
  Instrument_Sans,
  JetBrains_Mono,
  Mukta,
} from "next/font/google";
import { brand } from "@/config/brand";
import { PwaManager } from "@/components/app/pwa-manager";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-bricolage",
});

const instrument = Instrument_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-instrument",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-jetbrains",
});

const mukta = Mukta({
  subsets: ["latin", "devanagari"],
  weight: ["400", "600"],
  display: "swap",
  variable: "--font-mukta",
});

const appOrigin = process.env.APP_ORIGIN ?? "http://localhost:3001";

export const metadata: Metadata = {
  metadataBase: new URL(appOrigin),
  title: {
    default: `${brand.name} — ${brand.tagline}`,
    template: `%s — ${brand.name}`,
  },
  description: brand.shortDescription,
  applicationName: brand.name,
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: "/apple-touch-icon.png",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F6F1E7",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${instrument.variable} ${jetbrains.variable} ${mukta.variable}`}
    >
      <body className="flex min-h-dvh flex-col">
        {children}
        <PwaManager />
      </body>
    </html>
  );
}
