import Link from "next/link";
import Image from "next/image";
import { servicePhoto } from "@/config/photos";
import { Price } from "@/components/ui/price";
import { formatDuration } from "@/lib/money";
import type { CatalogService } from "@/features/catalog/catalog";

/** Catalog card: photo first, price loud enough to scan. */
export function ServiceCard({ service, priority = false }: { service: CatalogService; priority?: boolean }) {
  return (
    <Link
      href={`/services/${service.slug}` as never}
      className="lift press group flex w-full flex-col overflow-hidden rounded-card border border-line bg-surface"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-2">
        <Image
          src={servicePhoto(service.slug, service.category.slug)}
          alt=""
          fill
          priority={priority}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 300px"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4 md:p-5">
        <p className="text-caption font-semibold tracking-[0.08em] text-muted uppercase">
          {service.category.name}
        </p>
        <h3 className="text-heading leading-[1.3] font-semibold text-ink underline-offset-4 group-hover:underline md:text-heading">
          {service.name}
        </h3>
        <p className="line-clamp-2 text-body-sm leading-[20px] text-ink-2">{service.summary}</p>
        <div className="mt-auto flex flex-wrap items-baseline justify-between gap-2 pt-2">
          <Price paisa={service.basePricePaisa} pricingModel={service.pricingModel} />
          <span className="text-caption text-muted">
            {formatDuration(service.durationMinutes)}
          </span>
        </div>
      </div>
    </Link>
  );
}
