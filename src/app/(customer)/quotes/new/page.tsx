import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { QuoteRequestForm } from "@/components/quotes/quote-request-form";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { listAddresses } from "@/features/auth/addresses";
import { getActor } from "@/features/auth/session";
import { getAdminSettings } from "@/features/admin/settings";
import { getServiceBySlug, searchServices } from "@/features/catalog/catalog";
import { dict } from "@/i18n/server";
import { bookableDates, nepalDateKey, slotsForDate } from "@/lib/time";

export const metadata: Metadata = {
  title: "Request a quote",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

type Search = Promise<{ service?: string }>;

export default async function NewQuotePage({ searchParams }: { searchParams: Search }) {
  const t = await dict();
  const { service: slug } = await searchParams;
  const settings = await getAdminSettings();
  if (!settings.featureFlags.quotes) notFound();
  if (!slug) {
    const services = await searchServices({ limit: 50 });
    const quotable = services.filter((entry) =>
      ["INSPECTION_QUOTE", "CUSTOM_QUOTE"].includes(entry.pricingModel),
    );
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{t.quotes.chooseService}</h1>
        <p className="text-body-sm text-ink-2">{t.quotes.chooseIntro}</p>
        {quotable.length === 0 ? (
          <p className="text-body-sm text-ink-2">{t.quotes.empty}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {quotable.map((entry) => (
              <li key={entry.slug}>
                <Card>
                  <Link
                    href={`/quotes/new?service=${entry.slug}`}
                    className="flex min-h-11 items-center justify-between gap-3 p-4"
                  >
                    <span className="font-display text-heading text-ink">{entry.name}</span>
                    <span className="text-body-sm font-medium text-brand-700 underline underline-offset-4">
                      {t.quotes.cta}
                    </span>
                  </Link>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const service = await getServiceBySlug(slug);
  if (!service || !["INSPECTION_QUOTE", "CUSTOM_QUOTE"].includes(service.pricingModel)) {
    notFound();
  }

  const actor = await getActor();
  const now = new Date();
  const today = nepalDateKey(now);

  return (
    <div className="container-page flex max-w-[42rem] flex-col gap-4 py-8">
      <Link href={`/services/${service.slug}`} className="inline-flex min-h-11 items-center text-body-sm text-ink-2 underline underline-offset-4">
        {t.booking.backToService}
      </Link>
      <h1 className="font-display text-display-lg text-ink">{t.quotes.cta}</h1>

      {actor ? (
        <QuoteRequestForm
          service={{ slug: service.slug, name: service.name, categoryName: service.category.name }}
          addresses={await listAddresses(actor.userId)}
          defaultDate={today}
          initialDates={bookableDates(now)}
          initialSlots={slotsForDate(today, now)}
        />
      ) : (
        <Card className="flex flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{t.auth.signInTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.account.signedOut}</p>
          <Link href={`/signin?next=${encodeURIComponent(`/quotes/new?service=${service.slug}`)}`} className={buttonClasses("primary", "sm")}>
            {t.account.signIn}
          </Link>
        </Card>
      )}
    </div>
  );
}
