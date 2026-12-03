import type { Metadata } from "next";
import Link from "next/link";
import { AssistantChat } from "@/components/assistant/assistant-chat";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getAdminSettings } from "@/features/admin/settings";
import { en } from "@/i18n/en";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Help and support",
  description: "Answers about Sajilo Damak services, bookings, payments, rewards and support.",
};

export default async function HelpPage() {
  const settings = await getAdminSettings();

  return (
    <div className="container-page flex max-w-[46rem] flex-col gap-6 py-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-display-lg text-ink">{en.help.title}</h1>
        <p className="text-body text-ink-2">{en.help.intro}</p>
      </div>

      {settings.featureFlags.assistant ? (
        <Card className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-heading text-ink">{en.help.assistantTitle}</h2>
            <p className="text-body-sm text-ink-2">{en.help.assistantIntro}</p>
          </div>
          <AssistantChat />
        </Card>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{en.help.faqTitle}</h2>
        <div className="flex flex-col gap-2">
          {en.help.faq.map((item) => (
            <details key={item.q} className="rounded-card border border-line bg-surface p-4">
              <summary className="min-h-11 cursor-pointer text-body font-medium text-ink">
                {item.q}
              </summary>
              <p className="pt-2 text-body-sm text-ink-2">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <Card className="flex flex-col gap-2">
        <h2 className="font-display text-heading text-ink">{en.help.contactTitle}</h2>
        <p className="text-body-sm text-ink-2">{en.help.contactBody}</p>
        <Link href="/support" className={buttonClasses("secondary", "sm") + " self-start"}>
          {en.help.supportCta}
        </Link>
      </Card>
    </div>
  );
}
