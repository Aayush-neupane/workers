"use client";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="container-page flex flex-col gap-4 py-16" role="alert">
      <h1 className="font-display text-display-lg text-ink">Something went wrong</h1>
      <p className="max-w-[38rem] text-body text-ink-2">
        That page could not load. Try again, or go back to the home page.
      </p>
      <button
        type="button"
        onClick={reset}
        className="min-h-12 w-full max-w-[18rem] rounded-control bg-brand-700 px-6 text-body font-medium text-white"
      >
        Try again
      </button>
      {error.digest ? (
        <p className="text-caption text-muted">Reference: {error.digest}</p>
      ) : null}
    </div>
  );
}
