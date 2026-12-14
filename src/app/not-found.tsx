import Link from "next/link";
import { SearchField } from "@/components/app/search-field";
import { buttonClasses } from "@/components/ui/button";
import { dict } from "@/i18n/server";

export default async function NotFound() {
  const t = await dict();
  return (
    <main id="main" className="container-page flex min-h-[70vh] flex-col justify-center gap-6 py-16">
      <p className="mono-label">404</p>
      <h1 className="display-xl max-w-[18ch] font-semibold text-ink">
        {t.errors.notFoundTitle}
      </h1>
      <p className="max-w-[46ch] text-body text-ink-2">{t.errors.notFoundBody}</p>
      <div className="max-w-[540px]">
        <SearchField />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/" className={buttonClasses("primary", "md")}>
          {t.errors.goHome}
        </Link>
        <Link href="/services" className={buttonClasses("secondary", "md")}>
          {t.errors.browseServices}
        </Link>
        <Link href="/help" className={buttonClasses("ghost", "md")}>
          {t.errors.getHelp}
        </Link>
      </div>
    </main>
  );
}
