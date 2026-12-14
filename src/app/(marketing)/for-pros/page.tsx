import type { Metadata } from "next";
import Link from "next/link";
import { CtaBand } from "@/components/marketing/cta-band";
import { PageHero } from "@/components/marketing/page-hero";
import { Card } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { brand } from "@/config/brand";
import { photos } from "@/config/photos";
import { breadcrumbJsonLd, jsonLdHtml } from "@/features/catalog/json-ld";
import { dict } from "@/i18n/server";
import { appOrigin } from "@/lib/api";

export const metadata: Metadata = {
  title: "For pros",
  description:
    "Pros are invited by the office, verified before the first job and settled weekly. 15% platform fee on labour.",
  alternates: { canonical: "/for-pros" },
};

export default async function ForProsPage() {
  const t = await dict();
  const origin = appOrigin();
  return (
    <div className="flex flex-col">
      <script
        type="application/ld+json"
        // Structured data only; no user input is interpolated.
        dangerouslySetInnerHTML={{
          __html: jsonLdHtml(
            breadcrumbJsonLd(
              [
                { name: "Home", path: "/" },
                { name: "For pros", path: "/for-pros" },
              ],
              origin,
            ),
          ),
        }}
      />

      <PageHero
        title={t.forPros.title}
        intro={t.forPros.intro}
        image={photos.forPros}
        imageAlt="Local pros repairing a home together"
        crumbs={[
          { name: "Home", path: "/" },
          { name: "For pros", path: "/for-pros" },
        ]}
      >
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link href="/contact" className={buttonClasses("primary", "md")}>
            {t.forPros.ctaAction}
          </Link>
          <a href={`tel:+977${brand.supportPhone}`} className={buttonClasses("secondary", "md")}>
            {brand.supportPhone}
          </a>
        </div>
      </PageHero>

      <section className="container-page flex flex-col gap-4 py-10 md:py-16">
        <Card className="reveal flex flex-col gap-2">
          <h2 className="font-display text-title text-ink">{t.forPros.inviteTitle}</h2>
          <p className="max-w-[60ch] text-body-sm text-ink-2">{t.forPros.inviteBody}</p>
        </Card>

        <h2 className="pt-2 font-display text-title text-ink">{t.forPros.stepsTitle}</h2>
        <ol className="grid gap-3 md:grid-cols-4">
          {t.forPros.steps.map((step, index) => (
            <li
              key={step.title}
              className="reveal lift flex flex-col gap-2 rounded-card border border-line bg-surface p-4"
            >
              <span className="font-mono text-caption text-brick-600">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="font-display text-heading text-ink">{step.title}</h3>
              <p className="text-body-sm text-ink-2">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="section-lazy border-y border-line bg-surface-2">
        <div className="container-page grid gap-6 py-10 md:grid-cols-2 md:py-14">
          <div className="flex flex-col gap-3">
            <h2 className="font-display text-title text-ink">{t.forPros.earningsTitle}</h2>
            <p className="text-body-sm text-ink-2">{t.forPros.earningsBody}</p>
            <dl className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
              {t.forPros.earnings.map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-4 p-4">
                  <dt className="text-body-sm text-muted">{row.label}</dt>
                  <dd className="text-body-sm text-ink">{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="font-display text-title text-ink">{t.forPros.requirementsTitle}</h2>
            <ul className="flex flex-col gap-2">
              {t.forPros.requirements.map((requirement) => (
                <li
                  key={requirement}
                  className="flex items-start gap-2 rounded-card border border-line bg-surface p-4 text-body-sm text-ink-2"
                >
                  <span
                    aria-hidden="true"
                    className="mt-[7px] size-1.5 shrink-0 rounded-pill bg-brick-500"
                  />
                  {requirement}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="container-page flex flex-col gap-4 py-10 md:py-16">
        <div className="flex max-w-[52rem] flex-col gap-3">
          <h2 className="font-display text-title text-ink">{t.forPros.contactTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.forPros.contactBody}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/contact" className={buttonClasses("primary", "md")}>
              {t.forPros.ctaAction}
            </Link>
            <a
              href={`tel:+977${brand.supportPhone}`}
              className={buttonClasses("secondary", "md")}
            >
              {brand.supportPhone}
            </a>
          </div>
        </div>
      </section>

      <CtaBand
        title={t.forPros.ctaTitle}
        body={t.forPros.ctaBody}
        href="/contact"
        label={t.forPros.ctaAction}
      />
    </div>
  );
}
