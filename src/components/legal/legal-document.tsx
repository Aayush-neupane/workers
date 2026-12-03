import { Card } from "@/components/ui/card";
import { en } from "@/i18n/en";

export function LegalDocument({
  title,
  intro,
  sections,
}: {
  title: string;
  intro: string;
  sections: readonly { heading: string; body: string }[];
}) {
  return (
    <div className="container-page flex max-w-[42rem] flex-col gap-6 py-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-display-lg text-ink">{title}</h1>
        <p className="text-body text-ink-2">{intro}</p>
        <p className="rounded-control border border-brick-300 bg-brick-100 p-3 text-body-sm text-ink">
          {en.legal.draftNotice}
        </p>
      </div>

      {sections.map((section) => (
        <Card key={section.heading} className="flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{section.heading}</h2>
          <p className="text-body-sm text-ink-2">{section.body}</p>
        </Card>
      ))}
    </div>
  );
}
