import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Price } from "@/components/ui/price";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { getServiceBySlug } from "@/features/catalog/catalog";
import { formatDuration } from "@/lib/money";
import { en } from "@/i18n/en";

type Params = Promise<{ slug: string }>;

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

  return (
    <div className="container-page flex max-w-[42rem] flex-col gap-6 py-8">
      <div className="flex flex-col gap-2">
        <p className="mono-label">{service.category.name}</p>
        <h1 className="font-display text-display-lg text-ink">{service.name}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <Price paisa={service.basePricePaisa} pricingModel={service.pricingModel} size="lg" />
          <Badge tone="info">
            {en.service.duration} {formatDuration(service.durationMinutes)}
          </Badge>
        </div>
      </div>

      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{en.booking.placeholderTitle}</h2>
        <p className="text-body text-ink-2">{en.booking.placeholderBody}</p>
        <Link
          href={`/services/${service.slug}`}
          className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4"
        >
          {en.booking.backToService}
        </Link>
      </Card>
    </div>
  );
}
