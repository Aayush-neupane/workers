import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque,
  Instrument_Sans,
  JetBrains_Mono,
  Mukta,
} from "next/font/google";
import { brand } from "@/config/brand";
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

// Prices, booking numbers and labels: not on the critical path, so it is not
// preloaded. Two static weights instead of the variable file keep the webfont
// bytes down on the pages that show prices.
const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "600"],
  display: "swap",
  preload: false,
  variable: "--font-jetbrains",
});

// Devanagari only: Latin text uses Instrument Sans and Bricolage. Keeping one
// weight and no preload keeps font bytes off the critical path.
const mukta = Mukta({
  subsets: ["devanagari"],
  weight: ["400"],
  display: "swap",
  preload: false,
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
  openGraph: {
    type: "website",
    siteName: brand.name,
    locale: "en_NP",
    title: `${brand.name} — ${brand.tagline}`,
    description: brand.shortDescription,
  },
  twitter: {
    card: "summary",
    title: `${brand.name} — ${brand.tagline}`,
    description: brand.shortDescription,
  },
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
      <body className="flex min-h-dvh flex-col">{children}</body>
    </html>
  );
}
