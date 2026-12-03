import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { QuoteRequestForm } from "@/components/quotes/quote-request-form";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { listAddresses } from "@/features/auth/addresses";
import { getActor } from "@/features/auth/session";
import { getAdminSettings } from "@/features/admin/settings";
import { getServiceBySlug } from "@/features/catalog/catalog";
import { en } from "@/i18n/en";
import { bookableDates, nepalDateKey, slotsForDate } from "@/lib/time";

export const metadata: Metadata = {
  title: "Request a quote",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

type Search = Promise<{ service?: string }>;

export default async function NewQuotePage({ searchParams }: { searchParams: Search }) {
  const { service: slug } = await searchParams;
  const settings = await getAdminSettings();
  if (!settings.featureFlags.quotes) notFound();
  if (!slug) notFound();

  const service = await getServiceBySlug(slug);
  if (!service || !["INSPECTION_QUOTE", "CUSTOM_QUOTE"].includes(service.pricingModel)) {
    notFound();
  }

  const actor = await getActor();
  const now = new Date();
  const today = nepalDateKey(now);

  return (
    <div className="container-page flex max-w-[42rem] flex-col gap-4 py-8">
      <Link href={`/services/${service.slug}`} className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4">
        {en.booking.backToService}
      </Link>
      <h1 className="font-display text-display-lg text-ink">{en.quotes.cta}</h1>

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
          <h2 className="font-display text-heading text-ink">{en.auth.signInTitle}</h2>
          <p className="text-body-sm text-ink-2">{en.account.signedOut}</p>
          <Link href="/signin" className={buttonClasses("primary", "sm")}>
            {en.account.signIn}
          </Link>
        </Card>
      )}
    </div>
  );
}
