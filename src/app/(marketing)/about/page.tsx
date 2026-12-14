import type { Metadata } from "next";
import { PageHero } from "@/components/marketing/page-hero";
import { Card } from "@/components/ui/card";
import { photos } from "@/config/photos";
import { getAdminSettings } from "@/features/admin/settings";
import { dict } from "@/i18n/server";
import { fill } from "@/i18n/en";

export const metadata: Metadata = {
  title: "About Sajilo DMK",
  description: "Verified local pros, clear prices and customer-controlled completion in Damak.",
  alternates: { canonical: "/about" },
  openGraph: { url: "/about", title: "About Sajilo DMK" },
};

export default async function AboutPage() {
  const [t, settings] = await Promise.all([dict(), getAdminSettings()]);
  const sortedWards = [...settings.wards].sort((a, b) => a - b);
  const contiguous =
    sortedWards.length > 0 &&
    sortedWards.every((ward, index) => index === 0 || ward === (sortedWards[index - 1] ?? -1) + 1);
  const wardRange =
    sortedWards.length === 0
      ? "—"
      : contiguous
        ? `${sortedWards[0]}–${sortedWards[sortedWards.length - 1]}`
        : sortedWards.join(", ");
  const facts = [
    { label: t.about.factCity, value: settings.city.name },
    { label: t.about.factWards, value: wardRange },
    { label: t.about.factPros, value: t.about.prosInviteOnly },
    { label: t.about.factPrices, value: t.about.pricesFixedNpr },
  ];
  const sections = [
    { title: t.about.missionTitle, body: t.about.missionBody },
    { title: t.about.howTitle, body: t.about.howBody },
    { title: t.about.areaTitle, body: fill(t.about.areaBodyTemplate, { city: settings.city.name, wards: wardRange }) },
    { title: t.about.contactTitle, body: t.about.contactBody },
  ];

  return (
    <div className="flex flex-col">
      <PageHero
        title={t.about.title}
        intro={t.about.intro}
        image={photos.about}
        imageAlt="A quiet residential street in Nepal at dusk"
        crumbs={[
          { name: "Home", path: "/" },
          { name: "About", path: "/about" },
        ]}
      />

      <section className="container-page grid gap-6 py-10 md:grid-cols-[minmax(0,1fr)_320px] md:gap-10 md:py-16">
        <div className="flex flex-col gap-4">
          {sections.map((section) => (
            <Card key={section.title} className="reveal flex flex-col gap-2">
              <h2 className="text-title font-semibold text-ink">
                {section.title}
              </h2>
              <p className="max-w-[60ch] text-body text-ink-2">
                {section.body}
              </p>
            </Card>
          ))}
        </div>

        <aside className="flex flex-col gap-3">
          <div className="rounded-card bg-brick-100 p-6">
            <p className="text-caption font-semibold tracking-[0.08em] text-brick-600 uppercase">
              {t.about.servingLabel}
            </p>
            <p className="mt-2 text-display-lg font-semibold text-brand-700">
              {fill(t.about.servingWards, { city: settings.city.name, wards: wardRange })}
            </p>
            <p className="mt-2 text-body-sm text-ink-2">{t.about.servingHint}</p>
          </div>
          <dl className="divide-y divide-line rounded-card border border-line bg-surface">
            {facts.map((fact) => (
              <div key={fact.label} className="flex items-center justify-between gap-4 p-4">
                <dt className="text-body-sm text-muted">{fact.label}</dt>
                <dd className="text-body-sm font-medium text-ink">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </section>
    </div>
  );
}
