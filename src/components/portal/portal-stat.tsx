import type { ReactNode } from "react";
import Link from "next/link";

const base =
  "flex min-h-20 flex-col justify-between gap-2 border-t border-line-strong/80 pt-3 transition-colors duration-[var(--motion-fast)]";

/** One dashboard number as an open ledger line, not another boxed card. */
export function PortalStat({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  href?: string;
}) {
  const body = (
    <>
      <dt className="mono-label text-muted">{label}</dt>
      <dd className="font-display text-[30px] leading-none font-semibold tabular text-ink md:text-[34px]">
        {value}
      </dd>
      {hint ? <p className="text-caption text-ink-2">{hint}</p> : null}
    </>
  );

  return href ? (
    <Link href={href as never} className={`${base} group hover:border-brand-700`}>
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  );
}
