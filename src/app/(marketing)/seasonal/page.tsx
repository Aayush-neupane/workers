import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/marketing/page-hero";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { photos } from "@/config/photos";
import { dict } from "@/i18n/server";

export const metadata: Metadata = {
  title: "Seasonal checklists",
  description:
    "Monsoon, Tihar and winter home checklists for Damak. Book each fix with a verified pro.",
};

export default async function SeasonalPage() {
  const t = await dict();
  const lists = t.seasonal.lists;

  return (
    <div className="flex flex-col">
      <PageHero
        title={t.seasonal.title}
        intro={t.seasonal.intro}
        image={photos.resourceBooking}
        imageAlt="A person checking home repairs on a phone"
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Seasonal", path: "/seasonal" },
        ]}
      />

      <div className="container-page flex w-full max-w-[760px] flex-col gap-4 py-10 md:py-14">
        {lists.map((list) => (
          <Card key={list.title} className="flex flex-col gap-2">
            <h2 className="font-display text-heading text-ink">{list.title}</h2>
            <p className="text-body-sm text-ink-2">{list.body}</p>
            <ul className="flex flex-col divide-y divide-line">
              {list.items.map((item) => (
                <li key={item.label}>
                  <Link
                    href={`/book/${item.slug}`}
                    className="flex min-h-12 items-center justify-between gap-3 py-1 text-body-sm text-ink"
                  >
                    <span className="underline underline-offset-4">{item.label}</span>
                    <span aria-hidden="true" className="text-ink-2">
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ))}

        <Card className="flex flex-col gap-2 bg-brick-100">
          <h2 className="text-[20px] font-semibold text-brand-700">{t.seasonal.ctaTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.seasonal.ctaBody}</p>
          <Link href="/services" className={buttonClasses("primary", "sm") + " self-start"}>
            {t.seasonal.ctaAction}
          </Link>
        </Card>
      </div>
    </div>
  );
}
