import { en } from "@/i18n/en";

/** Search form: a plain GET form so it works without JavaScript. */
export function SearchField({
  defaultValue = "",
  placeholder = en.catalog.searchPlaceholder,
  label = en.catalog.searchLabel,
  action = "/services",
  submitLabel = en.catalog.searchAction,
  size = "md",
}: {
  defaultValue?: string;
  placeholder?: string;
  label?: string;
  action?: string;
  submitLabel?: string;
  size?: "md" | "lg";
}) {
  const height = size === "lg" ? "min-h-14" : "min-h-12";

  return (
    <form
      role="search"
      action={action}
      method="get"
      className="flex w-full flex-col gap-2 sm:flex-row sm:items-center"
    >
      <label htmlFor="catalog-search" className="sr-only">
        {label}
      </label>
      <div className="relative w-full min-w-0">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.7}
          strokeLinecap="round"
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-2"
        >
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4 4" />
        </svg>
        <input
          id="catalog-search"
          type="search"
          name="q"
          defaultValue={defaultValue}
          placeholder={placeholder}
          autoComplete="off"
          className={`${height} w-full rounded-pill border border-line bg-surface pr-4 pl-11 text-[16px] text-ink placeholder:text-muted focus-visible:border-brick-500 focus:outline-none`}
        />
      </div>
      <button
        type="submit"
        className={`${height} press inline-flex shrink-0 items-center justify-center gap-2 rounded-pill bg-brand-700 px-6 text-[15px] font-semibold text-brick-300 transition-colors duration-[var(--motion-fast)] hover:bg-brand-900`}
      >
        {submitLabel}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="size-4"
        >
          <path d="M4 12h15m0 0-5-5m5 5-5 5" />
        </svg>
      </button>
    </form>
  );
}
