import type { Metadata } from "next";
import Link from "next/link";
import { InstallButton } from "@/components/app/install-button";
import { StoreBadges } from "@/components/marketing/store-badges";
import { PageHero } from "@/components/marketing/page-hero";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { photos } from "@/config/photos";
import { dict } from "@/i18n/server";

export const metadata: Metadata = {
  title: "Get the app",
  description:
    "Install the Sajilo DMK app today on Android or iPhone. Native App Store and Google Play listings are coming.",
  alternates: { canonical: "/app" },
  openGraph: {
    url: "/app",
    title: "Get the app",
    description:
      "Install the Sajilo DMK app today on Android or iPhone. Native App Store and Google Play listings are coming.",
  },
};

function Steps({ steps }: { steps: readonly string[] }) {
  return (
    <ol className="flex list-decimal flex-col gap-2 pl-5">
      {steps.map((step) => (
        <li key={step} className="min-h-11 text-body-sm text-ink-2">
          {step}
        </li>
      ))}
    </ol>
  );
}

export default async function AppPage() {
  const t = await dict();

  return (
    <div className="flex flex-col">
      <PageHero
        title={t.appPage.title}
        intro={t.appPage.intro}
        image={photos.resourceBooking}
        imageAlt="A person booking a two-hour slot on a phone"
        crumbs={[
          { name: "Home", path: "/" },
          { name: "App", path: "/app" },
        ]}
      />

      <div className="container-page flex w-full max-w-[760px] flex-col gap-6 py-10 md:py-14">
        <Card className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-title font-semibold text-ink">{t.appPage.installTitle}</h2>
            <p className="text-body-sm text-ink-2">{t.appPage.installBody}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <InstallButton />
            <StoreBadges t={t} />
          </div>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card className="flex flex-col gap-2">
            <h2 className="text-title font-semibold text-ink">{t.appPage.androidTitle}</h2>
            <Steps steps={t.appPage.androidSteps} />
          </Card>
          <Card className="flex flex-col gap-2">
            <h2 className="text-title font-semibold text-ink">{t.appPage.iosTitle}</h2>
            <Steps steps={t.appPage.iosSteps} />
          </Card>
        </div>

        <Card className="flex flex-col gap-2">
          <h2 className="text-title font-semibold text-ink">{t.appPage.pwaTitle}</h2>
          <ul className="flex list-disc flex-col gap-2 pl-5">
            {t.appPage.pwaPoints.map((point) => (
              <li key={point} className="text-body-sm text-ink-2">
                {point}
              </li>
            ))}
          </ul>
        </Card>

        <Card className="flex flex-col gap-2 bg-brick-100">
          <h2 className="text-title font-semibold text-brand-700">{t.appPage.nativeTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.appPage.nativeBody}</p>
          <Link href="/contact" className={buttonClasses("primary", "sm") + " self-start"}>
            {t.appPage.updatesCta}
          </Link>
        </Card>
      </div>
    </div>
  );
}
