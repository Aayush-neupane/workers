import type { Metadata } from "next";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { brand } from "@/config/brand";
import { breadcrumbJsonLd } from "@/features/catalog/json-ld";
import { en, fill } from "@/i18n/en";

export const metadata: Metadata = {
  title: "Contact the office",
  description:
    "Phone the Damak office for bookings, cancellations and pros, or open a support ticket for an existing booking.",
  alternates: { canonical: "/contact" },
};

const origin = process.env.APP_ORIGIN ?? "http://localhost:3001";

export default function ContactPage() {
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
                { name: "Contact", path: "/contact" },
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
              {en.contact.title}
            </h1>
            <p className="text-body text-ink-2 md:text-[18px] md:leading-[26px]">
              {en.contact.intro}
            </p>
          </div>
        </div>
      </section>

      <section className="container-page grid gap-4 py-10 md:grid-cols-2 md:py-16">
        <Card className="reveal lift flex flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{en.contact.phoneTitle}</h2>
          <p className="text-body-sm text-ink-2">{en.contact.phoneBody}</p>
          <a
            href={`tel:+977${brand.supportPhone}`}
            className={buttonClasses("primary", "md") + " self-start"}
          >
            {fill(en.contact.phoneLabel, { phone: brand.supportPhone })}
          </a>
        </Card>

        <Card className="reveal lift flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{en.contact.hoursTitle}</h2>
          <p className="text-body-sm text-ink-2">{en.contact.hoursBody}</p>
          <p className="text-caption text-muted">{en.contact.areaNote}</p>
        </Card>

        <Card className="reveal lift flex flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{en.contact.supportTitle}</h2>
          <p className="text-body-sm text-ink-2">{en.contact.supportBody}</p>
          <Link href="/support" className={buttonClasses("secondary", "md") + " self-start"}>
            {en.contact.supportAction}
          </Link>
        </Card>

        <Card className="reveal lift flex flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{en.contact.helpTitle}</h2>
          <p className="text-body-sm text-ink-2">{en.contact.helpBody}</p>
          <Link href="/help" className={buttonClasses("secondary", "md") + " self-start"}>
            {en.contact.helpAction}
          </Link>
        </Card>

        <Card className="reveal lift flex flex-col gap-3 md:col-span-2">
          <h2 className="font-display text-heading text-ink">{en.contact.proTitle}</h2>
          <p className="text-body-sm text-ink-2">{en.contact.proBody}</p>
          <Link href="/for-pros" className={buttonClasses("ghost", "md") + " self-start"}>
            {en.contact.proAction}
          </Link>
        </Card>
      </section>
    </div>
  );
}
