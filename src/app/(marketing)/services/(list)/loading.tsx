import { ServiceCardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function ServicesLoading() {
  return (
    <div className="flex flex-col" aria-busy="true">
      <span className="sr-only">Loading services</span>
      <section className="border-b border-line bg-brick-100/60">
        <div className="container-page flex flex-col gap-4 py-8 md:py-12">
          <Skeleton className="h-4 w-44 rounded-control" />
          <Skeleton className="h-11 w-2/3 max-w-[28rem] rounded-card" />
          <Skeleton className="h-5 w-full max-w-[34rem] rounded-control" />
          <Skeleton className="h-12 w-full max-w-[560px] rounded-pill" />
        </div>
      </section>
      <div className="container-page flex flex-col gap-5 py-8 md:py-12">
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-11 w-24 rounded-pill" />
          ))}
        </div>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <li key={index}>
              <ServiceCardSkeleton />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
