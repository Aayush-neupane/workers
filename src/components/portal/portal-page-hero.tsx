import type { ReactNode } from "react";

/**
 * Editorial portal header: the repeating beat at the top of every logged-in
 * page. Paper grid, mono kicker, serif title and one short paragraph.
 */
export function PortalPageHero({
  eyebrow,
  title,
  body,
  meta,
  actions,
}: {
  eyebrow: string;
  title: string;
  body?: string;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="relative overflow-hidden border-b border-line">
      <span aria-hidden="true" className="grid-paper pointer-events-none absolute inset-0" />
      <div className="container-page relative py-8 md:py-11">
        <p className="mono-label flex items-center gap-2.5 text-brand-700">
          <span aria-hidden="true" className="h-px w-7 bg-brand-700/40" />
          {eyebrow}
        </p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <h1 className="max-w-[22ch] font-display text-display-xl leading-[1.04] font-semibold tracking-[-0.04em] text-ink md:text-display-xl">
            {title}
          </h1>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
        {body ? <p className="mt-3 max-w-[58ch] text-body text-ink-2">{body}</p> : null}
        {meta ? <div className="mt-4">{meta}</div> : null}
      </div>
    </div>
  );
}
