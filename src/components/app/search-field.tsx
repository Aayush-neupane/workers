import { useId } from "react";
import { dict } from "@/i18n/server";

/** Search form: a plain GET form so it works without JavaScript. */
export function SearchField(props: {
  defaultValue?: string;
  placeholder?: string;
  label?: string;
  action?: string;
  submitLabel?: string;
  size?: "md" | "lg";
}) {
  const searchId = useId();
  return <SearchFieldInner {...props} searchId={searchId} />;
}

async function SearchFieldInner({
  defaultValue = "",
  placeholder,
  label,
  action = "/services",
  submitLabel,
  size = "md",
  searchId,
}: {
  defaultValue?: string;
  placeholder?: string;
  label?: string;
  action?: string;
  submitLabel?: string;
  size?: "md" | "lg";
  searchId: string;
}) {
  const t = await dict();
  const text = {
    placeholder: placeholder ?? t.catalog.searchPlaceholder,
    label: label ?? t.catalog.searchLabel,
    submitLabel: submitLabel ?? t.catalog.searchAction,
  };
  const height = size === "lg" ? "min-h-14" : "min-h-12";

  return (
    <form
      role="search"
      action={action}
      method="get"
      className="flex w-full flex-col gap-2 sm:flex-row sm:items-center"
    >
      <label htmlFor={searchId} className="sr-only">
        {text.label}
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
          id={searchId}
          type="search"
          name="q"
          defaultValue={defaultValue}
          placeholder={text.placeholder}
          autoComplete="off"
          className={`${height} w-full rounded-pill border border-line bg-surface pr-4 pl-11 text-body text-ink placeholder:text-muted focus-visible:border-brick-500 focus:outline-none`}
        />
      </div>
      <button
        type="submit"
        className={`${height} press inline-flex shrink-0 items-center justify-center gap-2 rounded-pill bg-brand-700 px-6 text-body-sm font-semibold text-brick-300 transition-colors duration-[var(--motion-fast)] hover:bg-brand-900`}
      >
        {text.submitLabel}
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
