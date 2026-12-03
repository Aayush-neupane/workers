import Link from "next/link";

export function SectionHeader({
  eyebrow,
  title,
  href,
  linkLabel,
}: {
  eyebrow?: string;
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        {eyebrow ? <p className="mono-label">{eyebrow}</p> : null}
        <h2 className="font-display text-title text-ink">{title}</h2>
      </div>
      {href && linkLabel ? (
        <Link
          href={href as never}
          prefetch={false}
          className="flex min-h-11 shrink-0 items-center text-body-sm text-ink-2 underline underline-offset-4"
        >
          {linkLabel}
        </Link>
      ) : null}
    </div>
  );
}
