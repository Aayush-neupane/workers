import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";

export function AdminPageHeader({
  title,
  intro,
  action,
}: {
  title: string;
  intro?: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-display-lg text-ink">{title}</h1>
        {intro ? <p className="max-w-[65ch] text-body-sm text-ink-2">{intro}</p> : null}
      </div>
      {action ? (
        action.href.startsWith("/api/") ? (
          // A file download, not an app route: a plain anchor avoids a router
          // prefetch of the CSV response.
          <a href={action.href} className={buttonClasses("secondary", "sm")}>
            {action.label}
          </a>
        ) : (
          <Link href={action.href as never} className={buttonClasses("secondary", "sm")}>
            {action.label}
          </Link>
        )
      ) : null}
    </div>
  );
}
