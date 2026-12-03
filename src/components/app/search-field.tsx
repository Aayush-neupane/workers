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
  const height = size === "lg" ? "min-h-13" : "min-h-12";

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
      <input
        id="catalog-search"
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder={placeholder}
        autoComplete="off"
        className={`${height} w-full min-w-0 rounded-control border border-control-line bg-surface px-4 text-[16px] text-ink placeholder:text-muted focus-visible:border-ink`}
      />
      <button
        type="submit"
        className={`${height} press shrink-0 rounded-pill bg-brand-700 px-6 text-body-sm font-medium text-white transition-colors duration-[var(--motion-fast)] hover:bg-brand-900`}
      >
        {submitLabel}
      </button>
    </form>
  );
}
