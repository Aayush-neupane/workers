import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-page flex flex-col gap-4 py-16">
      <p className="mono-label">404</p>
      <h1 className="font-display text-display-lg text-ink">Page not found</h1>
      <p className="max-w-[38rem] text-body text-ink-2">
        That page does not exist. Start from the home page.
      </p>
      <Link
        href="/"
        className="inline-flex min-h-12 w-full max-w-[18rem] items-center justify-center rounded-control bg-brand-700 px-6 text-body font-medium text-white"
      >
        Go to home
      </Link>
    </div>
  );
}
