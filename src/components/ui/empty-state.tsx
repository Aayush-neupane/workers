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
    <div className="flex flex-col items-start gap-3 rounded-sheet border border-dashed border-line-strong/80 bg-surface-2/35 p-5 md:p-6">
      <span className="flex size-10 items-center justify-center rounded-full bg-brick-100 text-brick-600">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="size-5"
        >
          <path d="M4 13h4l1.5 3h5L16 13h4M5 5h14l1 8v5H4v-5l1-8Z" />
        </svg>
      </span>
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
