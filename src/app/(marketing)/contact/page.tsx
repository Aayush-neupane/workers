import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/marketing/page-hero";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { brand } from "@/config/brand";
import { photos } from "@/config/photos";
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

      <PageHero
        title={en.contact.title}
        intro={en.contact.intro}
        image={photos.contact}
        imageAlt="A desk with a calendar, phone and laptop"
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Contact", path: "/contact" },
        ]}
      >
        <a
          href={`tel:+977${brand.supportPhone}`}
          className={buttonClasses("primary", "md") + " w-fit"}
        >
          {fill(en.contact.phoneLabel, { phone: brand.supportPhone })}
        </a>
      </PageHero>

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
