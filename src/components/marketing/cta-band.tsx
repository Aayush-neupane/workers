import Link from "next/link";

/** Closing call to action on the public pages. One action, no competing links. */
export function CtaBand({
  title,
  body,
  href,
  label,
}: {
  title: string;
  body: string;
  href: string;
  label: string;
}) {
  return (
    <section className="bg-brand-900">
      <div className="container-page flex flex-col gap-5 py-10 md:flex-row md:items-center md:justify-between md:gap-8 md:py-14">
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-title text-surface md:text-display-lg">{title}</h2>
          <p className="max-w-[52ch] text-body-sm text-surface/80">{body}</p>
        </div>
        <Link
          href={href as never}
          prefetch={false}
          className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-control bg-surface px-6 text-body font-medium text-ink transition-transform duration-[var(--motion-fast)] active:scale-[0.98]"
        >
          {label}
        </Link>
      </div>
    </section>
  );
}
