import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Figtree, Fraunces, JetBrains_Mono, Mukta } from "next/font/google";
import { ServiceWorkerDevCleanup } from "@/components/app/service-worker-dev-cleanup";
import { PwaManager } from "@/components/app/pwa-manager";
import { brand } from "@/config/brand";
import { LocaleProvider } from "@/i18n/client";
import { dict, locale } from "@/i18n/server";
import { appOrigin } from "@/lib/api";
import "./globals.css";

// Body and UI.
const figtree = Figtree({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-figtree",
});

// Marketing display. Warm, slightly human, strong at the large sizes the
// public pages use; the logged-in portal keeps Fraunces.
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-bricolage",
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

export const metadata: Metadata = {
  metadataBase: new URL(appOrigin()),
  title: {
    default: `${brand.name} — ${brand.tagline}`,
    template: `%s — ${brand.name}`,
  },
  description: brand.shortDescription,
  applicationName: brand.name,
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon-v3.svg", type: "image/svg+xml" }, { url: "/icon-192-v3.png", sizes: "192x192", type: "image/png" }],
    apple: "/apple-touch-icon-v3.png",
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
  themeColor: "#F7F4ED",
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [current, dictionary] = await Promise.all([locale(), dict()]);
  return (
    <html
      lang={current === "ne" ? "ne" : "en"}
      className={`${figtree.variable} ${bricolage.variable} ${mukta.variable} ${fraunces.variable} ${jetbrains.variable}`}
    >
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="fixed -top-20 left-3 z-[100] inline-flex min-h-11 min-w-44 items-center justify-center rounded-pill bg-brand-700 px-5 text-body-sm font-semibold text-white focus:top-3"
        >
          {dictionary.errors.skipToContent}
        </a>
        <LocaleProvider value={dictionary}>
          {children}
          <PwaManager />
        </LocaleProvider>
        <ServiceWorkerDevCleanup />
      </body>
    </html>
  );
}
