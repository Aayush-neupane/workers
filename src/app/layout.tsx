import type { Metadata, Viewport } from "next";
import { Figtree, Fraunces, JetBrains_Mono, Mukta } from "next/font/google";
import { brand } from "@/config/brand";
import { LocaleProvider } from "@/i18n/client";
import { dict, locale } from "@/i18n/server";
import "./globals.css";

// One Latin family for the whole product, the way Thumbtack uses Rise. The
// variable file is the only webfont on the critical path; tabular numerals
// replace the old mono face.
const figtree = Figtree({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-figtree",
});

// Devanagari only: Latin text uses Figtree. Keeping one weight and no preload
// keeps font bytes off the critical path.
const mukta = Mukta({
  subsets: ["devanagari"],
  weight: ["400"],
  display: "swap",
  preload: false,
  variable: "--font-mukta",
});

// Portal-only editorial faces. `preload: false` keeps them off the marketing
// critical path; they only download on logged-in pages.
const fraunces = Fraunces({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-fraunces",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-jetbrains",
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
    icon: [{ url: "/icon-v2.svg", type: "image/svg+xml" }, { url: "/icon-192-v2.png", sizes: "192x192", type: "image/png" }],
    apple: "/apple-touch-icon-v2.png",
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
  themeColor: "#FFFFFF",
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [current, dictionary] = await Promise.all([locale(), dict()]);
  return (
    <html
      lang={current === "ne" ? "ne" : "en"}
      className={`${figtree.variable} ${mukta.variable} ${fraunces.variable} ${jetbrains.variable}`}
    >
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="fixed -top-20 left-3 z-[100] inline-flex min-h-11 min-w-44 items-center justify-center rounded-pill bg-brand-700 px-5 text-body-sm font-semibold text-white focus:top-3"
        >
          Skip to content
        </a>
        <LocaleProvider value={dictionary}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
