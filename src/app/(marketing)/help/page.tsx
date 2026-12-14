import type { Metadata } from "next";
import Link from "next/link";
import { AssistantChat } from "@/components/assistant/assistant-chat";
import { PageHero } from "@/components/marketing/page-hero";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { photos } from "@/config/photos";
import { getAdminSettings } from "@/features/admin/settings";
import { dict } from "@/i18n/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Help and support",
  description: "Answers about Sajilo DMK services, bookings, payments, rewards and support.",
  alternates: { canonical: "/help" },
  openGraph: {
    url: "/help",
    title: "Help and support",
    description: "Answers about Sajilo DMK services, bookings, payments, rewards and support.",
  },
};

export default async function HelpPage() {
  const t = await dict();
  const settings = await getAdminSettings();

  return (
    <div className="flex flex-col">
      <PageHero
        title={t.help.title}
        intro={t.help.intro}
        image={photos.resourceBooking}
        imageAlt="A person booking a two-hour slot on a phone"
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Help", path: "/help" },
        ]}
      />

      <div className="container-page flex w-full max-w-[760px] flex-col gap-6 py-10 md:py-14">
        {settings.featureFlags.assistant ? (
          <Card className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="text-title font-semibold text-ink">{t.help.assistantTitle}</h2>
              <p className="text-body-sm text-ink-2">{t.help.assistantIntro}</p>
            </div>
            <AssistantChat />
          </Card>
        ) : null}

        <section className="flex flex-col gap-3">
          <h2 className="text-title font-semibold text-ink">{t.help.faqTitle}</h2>
          <div className="flex flex-col gap-2">
            {t.help.faq.map((item) => (
              <details key={item.q} className="rounded-card border border-line bg-surface p-4">
                <summary className="min-h-11 cursor-pointer text-body font-medium text-ink">
                  {item.q}
                </summary>
                <p className="pt-2 text-body-sm text-ink-2">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <Card className="flex flex-col gap-2 bg-brick-100">
          <h2 className="text-title font-semibold text-brand-700">{t.help.contactTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.help.contactBody}</p>
          <Link href="/support" className={buttonClasses("primary", "sm") + " self-start"}>
            {t.help.supportCta}
          </Link>
        </Card>
      </div>
    </div>
  );
}
