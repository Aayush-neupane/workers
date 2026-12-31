import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingFlow } from "@/components/booking/booking-flow";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getActor } from "@/features/auth/session";
import { listAddresses } from "@/features/auth/addresses";
import { getServiceBySlug } from "@/features/catalog/catalog";
import { getPreferredProForService } from "@/features/favorites/favorites";
import { listMemberships } from "@/features/admin/companies";
import { getAdminSettings } from "@/features/admin/settings";
import { getRewardBalance } from "@/features/rewards/rewards";
import { getEnv } from "@/lib/env";
import { dict } from "@/i18n/server";
import { bookableDates, nepalDateKey, slotsForDate } from "@/lib/time";

type Params = Promise<{ slug: string }>;
type Search = Promise<{ pro?: string | string[] }>;

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const service = await getServiceBySlug(slug);
  return {
    title: service ? `Book ${service.name}` : "Book a service",
    robots: { index: false, follow: false },
  };
}

export default async function BookPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  const t = await dict();
  const { slug } = await params;
  const service = await getServiceBySlug(slug);
  if (!service) notFound();

  const settings = await getAdminSettings();
  const quoted =
    service.pricingModel === "INSPECTION_QUOTE" || service.pricingModel === "CUSTOM_QUOTE";
  if (quoted) {
    return (
      <div className="container-page max-w-[42rem] py-10">
        <Card className="flex flex-col gap-3">
          <h1 className="font-display text-display-lg text-ink">{t.service.requestQuote}</h1>
          <p className="text-body text-ink-2">
            {settings.featureFlags.quotes ? t.service.quoteNote : t.service.quoteOffNote}
          </p>
          <Link
            href={settings.featureFlags.quotes ? `/quotes/new?service=${service.slug}` : "/contact"}
            className={buttonClasses("primary", "md") + " self-start"}
          >
            {settings.featureFlags.quotes ? t.quotes.cta : t.contact.title}
          </Link>
          <Link
            href={`/services/${service.slug}`}
            className="inline-flex min-h-11 items-center self-start text-body-sm text-ink-2 underline underline-offset-4"
          >
            {t.booking.backToService}
          </Link>
        </Card>
      </div>
    );
  }

  const actor = await getActor();
  const { pro } = await searchParams;
  const proParam = typeof pro === "string" ? pro : Array.isArray(pro) ? pro[0] : undefined;
  const nextPath = `/book/${service.slug}${proParam ? `?pro=${proParam}` : ""}`;
  const initialPro =
    actor && typeof pro === "string" ? await getPreferredProForService(pro, service.slug) : null;
  const now = new Date();
  const today = nepalDateKey(now);
  const dates = bookableDates(now);
  const slots = slotsForDate(today, now);

  return (
    <div className="min-w-0">
      <div className="flex flex-col gap-2 pt-8">
        <p className="container-page mono-label">{service.category.name}</p>
        <h1 className="container-page font-display text-display-lg text-ink">{t.booking.pageTitle}</h1>
      </div>

      <div className="container-page max-w-[42rem] py-6">
        {actor ? (
          <BookingFlow
            service={{
              slug: service.slug,
              name: service.name,
              basePricePaisa: service.basePricePaisa,
              durationMinutes: service.durationMinutes,
              categoryName: service.category.name,
            }}
            addresses={await listAddresses(actor.userId)}
            defaultDate={today}
            initialDates={dates}
            initialSlots={slots}
            initialPro={initialPro}
            companies={await listMemberships(actor.userId)}
            rewardBalance={
              settings.featureFlags.rewards ? await getRewardBalance(actor.userId) : 0
            }
            onlinePayments={
              settings.featureFlags.online_payments && getEnv().PAYMENT_DRIVER !== "disabled"
            }
          />
        ) : (
          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-heading text-ink">{t.auth.signInTitle}</h2>
            <p className="text-body-sm text-ink-2">{t.account.signedOut}</p>
            <Link href={`/signin?next=${encodeURIComponent(nextPath)}`} className={buttonClasses("primary", "sm")}>
              {t.account.signIn}
            </Link>
            <Link
              href={`/services/${service.slug}`}
              className="inline-flex min-h-11 items-center text-body-sm text-ink-2 underline underline-offset-4"
            >
              {t.booking.backToService}
            </Link>
          </Card>
        )}
      </div>
    </div>
  );
}
