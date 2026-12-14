import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/marketing/page-hero";
import { WhatsAppSupportLink } from "@/components/support/whatsapp-support-link";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { brand } from "@/config/brand";
import { photos } from "@/config/photos";
import { breadcrumbJsonLd, jsonLdHtml } from "@/features/catalog/json-ld";
import { fill } from "@/i18n/en";
import { dict } from "@/i18n/server";
import { appOrigin } from "@/lib/api";

export const metadata: Metadata = {
  title: "Contact the office",
  description:
    "Phone the Damak office for bookings, cancellations and pros, or open a support ticket for an existing booking.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage() {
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
                { name: "Contact", path: "/contact" },
              ],
              origin,
            ),
          ),
        }}
      />

      <PageHero
        title={t.contact.title}
        intro={t.contact.intro}
        image={photos.contact}
        imageAlt="A desk with a calendar, phone and laptop"
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Contact", path: "/contact" },
        ]}
      >
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={`tel:+977${brand.supportPhone}`}
            className={buttonClasses("primary", "md") + " w-fit"}
          >
            {fill(t.contact.phoneLabel, { phone: brand.supportPhone })}
          </a>
          <WhatsAppSupportLink label={t.support.whatsapp} />
        </div>
      </PageHero>

      <section className="container-page grid gap-4 py-10 md:grid-cols-2 md:py-16">
        <Card className="reveal lift flex flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{t.contact.phoneTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.contact.phoneBody}</p>
          <a
            href={`tel:+977${brand.supportPhone}`}
            className={buttonClasses("primary", "md") + " self-start"}
          >
            {fill(t.contact.phoneLabel, { phone: brand.supportPhone })}
          </a>
        </Card>

        <Card className="reveal lift flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{t.contact.hoursTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.contact.hoursBody}</p>
          <p className="text-caption text-muted">{t.contact.areaNote}</p>
        </Card>

        <Card className="reveal lift flex flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{t.contact.supportTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.contact.supportBody}</p>
          <Link href="/support" className={buttonClasses("secondary", "md") + " self-start"}>
            {t.contact.supportAction}
          </Link>
        </Card>

        <Card className="reveal lift flex flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{t.contact.helpTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.contact.helpBody}</p>
          <Link href="/help" className={buttonClasses("secondary", "md") + " self-start"}>
            {t.contact.helpAction}
          </Link>
        </Card>

        <Card className="reveal lift flex flex-col gap-3 md:col-span-2">
          <h2 className="font-display text-heading text-ink">{t.contact.proTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.contact.proBody}</p>
          <Link href="/for-pros" className={buttonClasses("ghost", "md") + " self-start"}>
            {t.contact.proAction}
          </Link>
        </Card>
      </section>
    </div>
  );
}
