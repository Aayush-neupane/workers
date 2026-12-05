import type { Metadata } from "next";
import { PageHero } from "@/components/marketing/page-hero";
import { Card } from "@/components/ui/card";
import { photos } from "@/config/photos";
import { getAdminSettings } from "@/features/admin/settings";
import { dict } from "@/i18n/server";

export const metadata: Metadata = {
  title: "About Sajilo Damak",
  description: "Verified local pros, clear prices and customer-controlled completion in Damak.",
  alternates: { canonical: "/about" },
};

export default async function AboutPage() {
  const [t, settings] = await Promise.all([dict(), getAdminSettings()]);
  const facts = [
    { label: "City", value: settings.city.name },
    { label: "Wards", value: settings.wards.join(", ") },
    { label: "Pros", value: "Invite only" },
    { label: "Prices", value: "Fixed in NPR" },
  ];
  const sections = [
    { title: t.about.missionTitle, body: t.about.missionBody },
    { title: t.about.howTitle, body: t.about.howBody },
    { title: t.about.areaTitle, body: t.about.areaBody },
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
              <h2 className="text-[20px] leading-[26px] font-semibold text-ink md:text-[22px]">
                {section.title}
              </h2>
              <p className="max-w-[60ch] text-[15px] leading-[24px] text-ink-2">
                {section.body}
              </p>
            </Card>
          ))}
        </div>

        <aside className="flex flex-col gap-3">
          <div className="rounded-card bg-brick-100 p-6">
            <p className="text-[11px] font-semibold tracking-[0.08em] text-brick-600 uppercase">
              Serving
            </p>
            <p className="mt-2 text-[30px] leading-[1.1] font-semibold tracking-[-0.03em] text-brand-700">
              Damak wards 1–10
            </p>
            <p className="mt-2 text-[14px] leading-[21px] text-ink-2">
              A ward and a landmark are enough for the pro to find you.
            </p>
          </div>
          <dl className="divide-y divide-line rounded-card border border-line bg-surface">
            {facts.map((fact) => (
              <div key={fact.label} className="flex items-center justify-between gap-4 p-4">
                <dt className="text-[13px] text-muted">{fact.label}</dt>
                <dd className="text-[14px] font-medium text-ink">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </section>
    </div>
  );
}
