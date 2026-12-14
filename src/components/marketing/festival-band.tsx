import Link from "next/link";
import { fill } from "@/i18n/en";
import type { Dict } from "@/i18n/dict";
import { festivalFor } from "@/features/marketing/festivals";

/**
 * Date-gated festival band between the hero and the categories. Renders
 * nothing outside a gazetted window, so it can never show a stale countdown.
 */
export function FestivalBand({ t, now = new Date() }: { t: Dict; now?: Date }) {
  const hit = festivalFor(now);
  if (!hit) return null;

  const copy =
    hit.festival === "dashain"
      ? { title: t.home.festivals.dashainTitle, body: t.home.festivals.dashainBody }
      : { title: t.home.festivals.tiharTitle, body: t.home.festivals.tiharBody };

  return (
    <section className="border-b border-line bg-brand-900 text-white">
      <div className="container-marketing flex flex-col gap-3 py-6 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <p className="mono-label text-brick-300">
            {hit.daysToPeak > 0
              ? fill(t.home.festivals.countdown, { count: hit.daysToPeak })
              : t.home.festivals.nowOn}
          </p>
          <h2 className="font-display text-heading font-semibold">{copy.title}</h2>
          <p className="max-w-[60ch] text-body-sm text-white/75">{copy.body}</p>
        </div>
        <Link
          href="/bundles"
          prefetch={false}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-pill bg-brick-100 px-5 text-body-sm font-semibold text-brand-700"
        >
          {t.home.festivals.cta}
        </Link>
      </div>
    </section>
  );
}
