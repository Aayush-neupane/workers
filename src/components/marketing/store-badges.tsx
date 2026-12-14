import Link from "next/link";
import type { Dict } from "@/i18n/dict";

/**
 * Official-style store badges. There are no native listings yet, so both
 * badges link to `/app`: one tap installs the PWA today, and the page
 * explains the iOS/Android roadmap. No invented store URLs.
 */
export function StoreBadges({ t }: { t: Dict }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      <Link
        href="/app"
        aria-label={`${t.home.app.downloadOn} ${t.home.app.appStore}`}
        className="inline-flex min-h-12 items-center gap-3 rounded-card bg-ink px-4 py-2 text-paper"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-6 shrink-0">
          <path d="M16.36 12.76c0-2.31 1.89-3.42 1.98-3.48-1.08-1.58-2.76-1.8-3.36-1.82-1.43-.15-2.79.84-3.51.84-.72 0-1.84-.82-3.03-.8-1.56.02-3 .9-3.8 2.3-1.63 2.83-.42 7.02 1.17 9.32.78 1.13 1.71 2.4 2.93 2.35 1.18-.05 1.62-.76 3.04-.76s1.82.76 3.06.74c1.26-.02 2.06-1.15 2.83-2.29.89-1.3 1.26-2.56 1.28-2.62-.03-.02-2.46-.95-2.59-3.76ZM14.16 4.1c.64-.78 1.07-1.86.95-2.94-.92.04-2.03.61-2.69 1.39-.59.68-1.11 1.77-.97 2.82 1.02.08 2.07-.52 2.71-1.27Z" />
        </svg>
        <span className="flex flex-col leading-tight">
          <span className="text-caption font-medium tracking-[0.08em] uppercase opacity-70">
            {t.home.app.downloadOn}
          </span>
          <span className="text-heading font-semibold">{t.home.app.appStore}</span>
        </span>
      </Link>

      <Link
        href="/app"
        aria-label={`${t.home.app.getItOn} ${t.home.app.googlePlay}`}
        className="inline-flex min-h-12 items-center gap-3 rounded-card bg-ink px-4 py-2 text-paper"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 shrink-0">
          <path
            fill="#EA4335"
            d="M3.6 2.3c-.3.3-.5.8-.5 1.4v16.6c0 .6.2 1.1.5 1.4l.1.1 9.3-9.3v-.2L3.7 2.2l-.1.1Z"
          />
          <path
            fill="#FBBC04"
            d="m16.9 8.2-3.9 3.9L3.6 2.7c.4-.4 1-.5 1.7-.2l11.6 5.7Z"
          />
          <path
            fill="#34A853"
            d="m16.9 15.8-11.6 5.7c-.7.3-1.3.2-1.7-.2l9.4-9.4 3.9 3.9Z"
          />
          <path
            fill="#4285F4"
            d="M20.4 10.9c.8.5.8 1.7 0 2.2l-3.5 2.7-3.9-3.9 3.9-3.9 3.5 2.9Z"
          />
        </svg>
        <span className="flex flex-col leading-tight">
          <span className="text-caption font-medium tracking-[0.08em] uppercase opacity-70">
            {t.home.app.getItOn}
          </span>
          <span className="text-heading font-semibold">{t.home.app.googlePlay}</span>
        </span>
      </Link>
    </div>
  );
}
