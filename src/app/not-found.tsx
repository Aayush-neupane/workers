import Link from "next/link";
import { SearchField } from "@/components/app/search-field";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="container-page flex min-h-[70vh] flex-col justify-center gap-6 py-16">
      <p className="mono-label">404</p>
      <h1 className="max-w-[18ch] text-[38px] leading-[1.05] font-semibold tracking-[-0.04em] text-ink md:text-[56px]">
        This page took the day off.
      </h1>
      <p className="max-w-[46ch] text-body text-ink-2">
        That address does not exist. Search for the job you need, or start from the catalog.
      </p>
      <div className="max-w-[540px]">
        <SearchField />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/" className={buttonClasses("primary", "md")}>
          Go to home
        </Link>
        <Link href="/services" className={buttonClasses("secondary", "md")}>
          Browse services
        </Link>
        <Link href="/help" className={buttonClasses("ghost", "md")}>
          Get help
        </Link>
      </div>
    </div>
  );
}
