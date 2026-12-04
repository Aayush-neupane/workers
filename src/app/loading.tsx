export default function Loading() {
  return (
    <div className="container-page flex flex-col gap-5 py-12" aria-busy="true">
      <span className="sr-only">Loading</span>
      <div className="h-5 w-40 animate-pulse rounded-control bg-surface-2" />
      <div className="h-11 w-2/3 max-w-[28rem] animate-pulse rounded-card bg-surface-2" />
      <div className="h-5 w-full max-w-[34rem] animate-pulse rounded-control bg-surface-2" />
      <div className="h-52 w-full max-w-[38rem] animate-pulse rounded-card bg-surface-2" />
    </div>
  );
}
