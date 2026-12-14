import { dict } from "@/i18n/server";

export async function LegalDocument({
  title,
  intro,
  sections,
}: {
  title: string;
  intro: string;
  sections: readonly { heading: string; body: string }[];
}) {
  const t = await dict();
  return (
    <div className="container-page flex max-w-[720px] flex-col gap-8 py-12 md:py-16">
      <header className="flex flex-col gap-3">
        <h1 className="text-display-xl leading-[1.1] font-semibold tracking-[-0.03em] text-ink md:text-display-xl">
          {title}
        </h1>
        <p className="text-body-sm leading-[24px] text-ink-2">{intro}</p>
        <p className="rounded-card border border-brick-300 bg-brick-100 p-3 text-body-sm leading-[20px] text-ink">
          {t.legal.draftNotice}
        </p>
      </header>

      <div className="flex flex-col">
        {sections.map((section) => (
          <section
            key={section.heading}
            className="flex flex-col gap-2 border-t border-line py-6 first:border-t-0 first:pt-0"
          >
            <h2 className="text-heading leading-[26px] font-semibold text-ink">{section.heading}</h2>
            <p className="whitespace-pre-line text-body-sm leading-[24px] text-ink-2">
              {section.body}
            </p>
          </section>
        ))}
      </div>
    </div>
  );
}
