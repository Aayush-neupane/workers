import { brand } from "@/config/brand";
import { en } from "@/i18n/en";

export default function HomePage() {
  return (
    <div className="container-page flex flex-col gap-10 py-10 md:gap-16 md:py-20">
      <section className="flex max-w-[38rem] flex-col gap-4">
        <p className="mono-label">{brand.city} · Wards 1–10</p>
        <h1 className="font-display text-[32px] leading-[36px] font-semibold text-ink md:text-[56px] md:leading-[60px]">
          {en.home.headline}
        </h1>
        <p className="text-body text-ink-2 md:text-[18px]">{en.home.subhead}</p>
      </section>

      <section aria-label="Trust" className="flex flex-wrap gap-2">
        {en.home.trust.map((item) => (
          <span
            key={item}
            className="inline-flex min-h-9 items-center rounded-pill border border-line bg-surface px-3 text-body-sm text-ink-2"
          >
            {item}
          </span>
        ))}
      </section>

      <section className="flex max-w-[38rem] flex-col gap-3 rounded-sheet border border-line bg-surface p-4 md:p-5">
        <h2 className="font-display text-heading">{en.home.emptyHeading}</h2>
        <p className="text-body-sm text-ink-2">{en.home.emptyBody}</p>
      </section>
    </div>
  );
}
