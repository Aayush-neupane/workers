import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingFlow } from "@/components/booking/booking-flow";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getActor } from "@/features/auth/session";
import { listAddresses } from "@/features/auth/addresses";
import { getServiceBySlug } from "@/features/catalog/catalog";
import { getAdminSettings } from "@/features/admin/settings";
import { getRewardBalance } from "@/features/rewards/rewards";
import { en } from "@/i18n/en";
import { bookableDates, nepalDateKey, slotsForDate } from "@/lib/time";

type Params = Promise<{ slug: string }>;

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const service = await getServiceBySlug(slug);
  return {
    title: service ? `Book ${service.name}` : "Book a service",
    robots: { index: false, follow: false },
  };
}

export default async function BookPage({ params }: { params: Params }) {
  const { slug } = await params;
  const service = await getServiceBySlug(slug);
  if (!service) notFound();

  const actor = await getActor();
  const now = new Date();
  const today = nepalDateKey(now);
  const dates = bookableDates(now);
  const slots = slotsForDate(today, now);

  return (
    <div className="min-w-0">
      <div className="flex flex-col gap-2 pt-8">
        <p className="container-page mono-label">{service.category.name}</p>
        <h1 className="container-page font-display text-display-lg text-ink">{en.booking.pageTitle}</h1>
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
            rewardBalance={
              (await getAdminSettings()).featureFlags.rewards ? await getRewardBalance(actor.userId) : 0
            }
          />
        ) : (
          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-heading text-ink">{en.auth.signInTitle}</h2>
            <p className="text-body-sm text-ink-2">{en.account.signedOut}</p>
            <Link href="/signin" className={buttonClasses("primary", "sm")}>
              {en.account.signIn}
            </Link>
            <Link
              href={`/services/${service.slug}`}
              className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4"
            >
              {en.booking.backToService}
            </Link>
          </Card>
        )}
      </div>
    </div>
  );
}
