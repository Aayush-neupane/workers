import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-card border border-line bg-surface p-[var(--layout-card-padding-mobile)] md:p-[var(--layout-card-padding-desktop)]">
      <h2 className="font-display text-heading text-ink">{title}</h2>
      <p className="max-w-[42ch] text-body-sm text-ink-2">{body}</p>
      {action ? (
        <Link href={action.href as never} className={buttonClasses("secondary", "sm")}>
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}
