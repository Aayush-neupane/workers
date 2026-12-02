import type { Metadata } from "next";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { en } from "@/i18n/en";

export const metadata: Metadata = { title: "Offline", robots: { index: false, follow: false } };

export default function OfflinePage() {
  return (
    <main id="main" className="container-page flex flex-1 flex-col justify-center py-16">
      <p className="mono-label">Sajilo Damak</p>
      <h1 className="mt-2 font-display text-display-lg text-ink">{en.pwa.offlineTitle}</h1>
      <p className="mt-3 max-w-[38rem] text-body text-ink-2">{en.pwa.offlineBody}</p>
      <div className="mt-6">
        <Link href="/" className={buttonClasses("primary")}>
          {en.pwa.offlineBack}
        </Link>
      </div>
    </main>
  );
}
