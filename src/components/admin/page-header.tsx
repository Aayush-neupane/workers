import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { dict } from "@/i18n/server";

const DOWNLOAD_PREFIXES = ["/api/v1/admin/finance/export"] as const;

function isDownloadHref(href: string): boolean {
  return DOWNLOAD_PREFIXES.some((prefix) => href === prefix || href.startsWith(`${prefix}?`));
}

/**
 * Admin pages sit inside the shell's padded main column, so the hero bleeds
 * back to its edges and uses the same paper-grid / serif rhythm as the portal.
 */
export async function AdminPageHeader({
  title,
  intro,
  action,
}: {
  title: string;
  intro?: string;
  action?: { href: string; label: string };
}) {
  const t = await dict();
  return (
    <div className="relative -mx-4 -mt-6 mb-6 overflow-hidden border-b border-line md:-mx-6 lg:-mx-8">
      <span aria-hidden="true" className="grid-paper pointer-events-none absolute inset-0" />
      <div className="relative px-4 py-7 md:px-6 md:py-9 lg:px-8">
        <p className="mono-label flex items-center gap-2.5 text-brand-700">
          <span aria-hidden="true" className="h-px w-7 bg-brand-700/40" />
          {t.portal.officeEyebrow}
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <h1 className="max-w-[24ch] font-display text-display-xl leading-[1.04] font-semibold tracking-[-0.04em] text-ink md:text-display-xl">
            {title}
          </h1>
          {action ? (
            isDownloadHref(action.href) ? (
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
        {intro ? (
          <p className="mt-3 max-w-[58ch] text-body-sm text-ink-2">{intro}</p>
        ) : null}
      </div>
    </div>
  );
}
