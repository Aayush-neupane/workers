import type { ReactNode } from "react";
import Link from "next/link";

const base =
  "flex min-h-24 flex-col justify-between gap-3 rounded-card border border-line bg-surface p-4 transition-colors duration-[var(--motion-fast)]";

/** One dashboard number: mono label, serif figure, one line of context. */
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
      <dd className="font-display text-[28px] leading-none font-semibold tabular text-ink md:text-[32px]">
        {value}
      </dd>
      {hint ? <p className="text-caption text-ink-2">{hint}</p> : null}
    </>
  );

  return href ? (
    <Link href={href as never} className={`${base} hover:border-line-strong`}>
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  );
}
