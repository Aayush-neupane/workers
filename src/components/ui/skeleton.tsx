/** Content skeletons, never spinners, for catalog surfaces. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-card bg-surface-2 ${className}`} aria-hidden="true" />;
}

export function ServiceCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-card border border-line bg-surface">
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="flex flex-col gap-2 p-4 md:p-5">
        <Skeleton className="h-3 w-20 rounded-control" />
        <Skeleton className="h-5 w-3/4 rounded-control" />
        <Skeleton className="h-4 w-full rounded-control" />
        <Skeleton className="h-4 w-1/2 rounded-control" />
      </div>
    </div>
  );
}
