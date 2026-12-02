import Link from "next/link";
import { ServiceImage } from "@/components/app/service-image";
import { Price } from "@/components/ui/price";
import { formatDuration } from "@/lib/money";
import type { CatalogService } from "@/features/catalog/catalog";

/** Catalog card: price is the loudest element after the name. */
export function ServiceCard({ service }: { service: CatalogService }) {
  return (
    <Link
      href={`/services/${service.slug}`}
      className="group flex flex-col gap-3 rounded-card border border-line bg-surface p-[var(--layout-card-padding-mobile)] transition-colors duration-[var(--motion-fast)] md:p-[var(--layout-card-padding-desktop)]"
    >
      <ServiceImage label={service.category.name} />
      <div className="flex flex-col gap-1">
        <p className="mono-label">{service.category.name}</p>
        <h3 className="font-display text-heading text-ink underline-offset-4 group-hover:underline">
          {service.name}
        </h3>
      </div>
      <p className="line-clamp-2 text-body-sm text-ink-2">{service.summary}</p>
      <div className="mt-auto flex flex-wrap items-baseline justify-between gap-2 pt-1">
        <Price paisa={service.basePricePaisa} pricingModel={service.pricingModel} />
        <span className="text-caption text-muted">
          {formatDuration(service.durationMinutes)}
        </span>
      </div>
    </Link>
  );
}
