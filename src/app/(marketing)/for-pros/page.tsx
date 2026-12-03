import type { Metadata } from "next";
import Link from "next/link";
import { CtaBand } from "@/components/marketing/cta-band";
import { Card } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { brand } from "@/config/brand";
import { breadcrumbJsonLd } from "@/features/catalog/json-ld";
import { en } from "@/i18n/en";

export const metadata: Metadata = {
  title: "For pros",
  description:
    "Pros are invited by the office, verified before the first job and settled weekly. 15% platform fee on labour.",
  alternates: { canonical: "/for-pros" },
};

const origin = process.env.APP_ORIGIN ?? "http://localhost:3001";

export default function ForProsPage() {
  return (
    <div className="flex flex-col">
      <script
        type="application/ld+json"
        // Structured data only; no user input is interpolated.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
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

      <section className="hero-wash relative overflow-hidden border-b border-line">
        <div
          aria-hidden="true"
          className="blob pointer-events-none absolute -top-40 right-[-10%] size-[22rem] rounded-full bg-brick-100 blur-3xl"
        />
        <div className="container-page relative pt-8 pb-10 md:pt-14 md:pb-16">
          <div className="flex max-w-[46rem] flex-col gap-3">
            <p className="mono-label flex items-center gap-2">
              <span className="live-dot" aria-hidden="true" />
              {en.catalog.eyebrow}
            </p>
            <h1 className="font-display text-display-lg text-ink md:text-[44px] md:leading-[48px]">
              {en.forPros.title}
            </h1>
            <p className="text-body text-ink-2 md:text-[18px] md:leading-[26px]">
              {en.forPros.intro}
            </p>
          </div>
        </div>
      </section>

      <section className="container-page flex flex-col gap-4 py-10 md:py-16">
        <Card className="reveal flex flex-col gap-2">
          <h2 className="font-display text-title text-ink">{en.forPros.inviteTitle}</h2>
          <p className="max-w-[60ch] text-body-sm text-ink-2">{en.forPros.inviteBody}</p>
        </Card>

        <h2 className="pt-2 font-display text-title text-ink">{en.forPros.stepsTitle}</h2>
        <ol className="grid gap-3 md:grid-cols-4">
          {en.forPros.steps.map((step, index) => (
            <li
              key={step.title}
              className="reveal lift flex flex-col gap-2 rounded-card border border-line bg-surface p-4"
            >
              <span className="font-mono text-caption text-brick-500">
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
            <h2 className="font-display text-title text-ink">{en.forPros.earningsTitle}</h2>
            <p className="text-body-sm text-ink-2">{en.forPros.earningsBody}</p>
            <dl className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface">
              {en.forPros.earnings.map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-4 p-4">
                  <dt className="text-body-sm text-muted">{row.label}</dt>
                  <dd className="text-body-sm text-ink">{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="font-display text-title text-ink">{en.forPros.requirementsTitle}</h2>
            <ul className="flex flex-col gap-2">
              {en.forPros.requirements.map((requirement) => (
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
          <h2 className="font-display text-title text-ink">{en.forPros.contactTitle}</h2>
          <p className="text-body-sm text-ink-2">{en.forPros.contactBody}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/contact" className={buttonClasses("primary", "md")}>
              {en.forPros.ctaAction}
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
        title={en.forPros.ctaTitle}
        body={en.forPros.ctaBody}
        href="/contact"
        label={en.forPros.ctaAction}
      />
    </div>
  );
}
