export default function Loading() {
  return (
    <div className="container-page flex flex-col gap-4 py-10" aria-busy="true">
      <span className="sr-only">Loading</span>
      <div className="h-9 w-2/3 rounded-md bg-surface-2" />
      <div className="h-5 w-full max-w-[28rem] rounded-md bg-surface-2" />
      <div className="h-40 w-full max-w-[38rem] rounded-lg bg-surface-2" />
    </div>
  );
}
