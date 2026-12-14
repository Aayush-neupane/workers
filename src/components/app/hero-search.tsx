import { dict } from "@/i18n/server";

/**
 * Hero search, shaped like Thumbtack's: one big prompt, a fixed Damak
 * location pill and a wide primary button. A plain GET form, so it works
 * without JavaScript.
 */
export async function HeroSearch() {
  const t = await dict();
  return (
    <form
      role="search"
      action="/services"
      method="get"
      className="hero-search w-full max-w-[600px] p-3 focus-within:ring-2 focus-within:ring-brand-700 focus-within:ring-offset-2 md:p-4"
    >
      <label htmlFor="hero-search" className="sr-only">
        {t.home.searchLabel}
      </label>
      <div className="relative">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          aria-hidden="true"
          className="pointer-events-none absolute top-4 left-1 size-6 text-ink-2"
        >
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4 4" />
        </svg>
        <textarea
          id="hero-search"
          name="q"
          rows={2}
          autoComplete="off"
          placeholder={t.home.heroSearchPlaceholder}
          className="w-full min-w-0 resize-none bg-transparent py-3 pr-2 pl-9 text-body leading-[24px] text-ink placeholder:text-muted focus:outline-none md:h-14 md:text-heading"
        />
      </div>

      <div className="mt-3 flex items-center gap-2 md:mt-4 md:gap-3">
        <span className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-pill border border-line px-4 text-body-sm text-ink-2">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="size-5 shrink-0"
          >
            <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
            <circle cx="12" cy="11" r="2" />
          </svg>
          <span className="truncate">{t.home.heroLocation}</span>
        </span>
        <button
          type="submit"
          className="press group inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-pill bg-brand-700 py-1.5 pr-1.5 pl-6 text-body-sm font-semibold text-brick-300 transition-colors duration-[var(--motion-fast)] hover:bg-brand-900"
        >
          {t.home.searchAction}
          <span className="flex size-9 items-center justify-center rounded-full bg-white/10 transition-transform duration-[var(--motion-fast)] group-hover:translate-x-0.5">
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
          </span>
        </button>
      </div>
    </form>
  );
}
