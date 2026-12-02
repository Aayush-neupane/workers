import { ServiceCardSkeleton } from "@/components/ui/skeleton";

export default function ServicesLoading() {
  return (
    <div className="container-page flex flex-col gap-6 py-8" aria-busy="true">
      <span className="sr-only">Loading services</span>
      <div className="h-9 w-2/3 rounded-card bg-surface-2" />
      <div className="h-12 w-full max-w-[38rem] rounded-control bg-surface-2" />
      <div className="flex gap-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-11 w-24 rounded-pill bg-surface-2" />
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
  );
}
