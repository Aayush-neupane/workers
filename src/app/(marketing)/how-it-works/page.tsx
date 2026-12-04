import type { Metadata } from "next";
import { CtaBand } from "@/components/marketing/cta-band";
import { FaqList } from "@/components/marketing/faq-list";
import { HowItWorksSteps } from "@/components/marketing/steps";
import { PageHero } from "@/components/marketing/page-hero";
import { Card } from "@/components/ui/card";
import { photos } from "@/config/photos";
import { breadcrumbJsonLd } from "@/features/catalog/json-ld";
import { en } from "@/i18n/en";

export const metadata: Metadata = {
  title: "How booking works",
  description:
    "Fixed prices, two-hour slots, a verified pro and a completion code you share only after the job is done.",
  alternates: { canonical: "/how-it-works" },
};

const origin = process.env.APP_ORIGIN ?? "http://localhost:3001";

export default function HowItWorksPage() {
  const details = [
    { title: en.howItWorks.codeTitle, body: en.howItWorks.codeBody },
    { title: en.howItWorks.paymentTitle, body: en.howItWorks.paymentBody },
    { title: en.howItWorks.cancelTitle, body: en.howItWorks.cancelBody },
    { title: en.howItWorks.areaTitle, body: en.howItWorks.areaBody },
  ];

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
                { name: "How booking works", path: "/how-it-works" },
              ],
              origin,
            ),
          ),
        }}
      />

      <PageHero
        title={en.howItWorks.title}
        intro={en.howItWorks.intro}
        image={photos.projectRefresh}
        imageAlt="A bright living room after a refresh"
        crumbs={[
          { name: "Home", path: "/" },
          { name: "How booking works", path: "/how-it-works" },
        ]}
      />

      <section className="container-page flex flex-col gap-4 py-10 md:py-16">
        <h2 className="font-display text-title text-ink">{en.howItWorks.stepsTitle}</h2>
        <HowItWorksSteps />
      </section>

      <section className="section-lazy border-y border-line bg-surface-2">
        <div className="container-page flex flex-col gap-5 py-10 md:py-14">
          <div className="flex flex-col gap-2">
            <h2 className="font-display text-title text-ink">{en.howItWorks.afterTitle}</h2>
            <p className="max-w-[60ch] text-body-sm text-ink-2">{en.howItWorks.afterBody}</p>
          </div>
          <ol className="grid gap-3 md:grid-cols-5">
            {en.howItWorks.statuses.map((status, index) => (
              <li
                key={status.title}
                className="reveal lift flex flex-col gap-2 rounded-card border border-line bg-surface p-4"
              >
                <span className="font-mono text-caption text-brick-600">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="font-display text-heading text-ink">{status.title}</h3>
                <p className="text-body-sm text-ink-2">{status.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="container-page grid gap-4 py-10 md:grid-cols-2 md:py-16">
        {details.map((detail) => (
          <Card key={detail.title} className="reveal lift flex flex-col gap-2">
            <h2 className="font-display text-heading text-ink">{detail.title}</h2>
            <p className="text-body-sm text-ink-2">{detail.body}</p>
          </Card>
        ))}
      </section>

      <section className="border-t border-line">
        <div className="container-page py-10 md:py-16">
          <div className="flex max-w-[48rem] flex-col gap-4">
            <h2 className="font-display text-title text-ink">{en.howItWorks.faqTitle}</h2>
            <FaqList items={en.howItWorks.faq} />
          </div>
        </div>
      </section>

      <CtaBand
        title={en.home.ctaTitle}
        body={en.home.ctaBody}
        href="/services"
        label={en.howItWorks.ctaAction}
      />
    </div>
  );
}
