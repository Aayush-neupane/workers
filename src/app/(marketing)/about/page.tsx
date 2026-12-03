import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { en } from "@/i18n/en";

export const metadata: Metadata = {
  title: "About Sajilo Damak",
  description: "Verified local pros, clear prices and customer-controlled completion in Damak.",
};

export default function AboutPage() {
  return (
    <div className="container-page flex max-w-[42rem] flex-col gap-6 py-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-display-lg text-ink">{en.about.title}</h1>
        <p className="text-body text-ink-2">{en.about.intro}</p>
      </div>

      <Card className="flex flex-col gap-2">
        <h2 className="font-display text-heading text-ink">{en.about.missionTitle}</h2>
        <p className="text-body-sm text-ink-2">{en.about.missionBody}</p>
      </Card>
      <Card className="flex flex-col gap-2">
        <h2 className="font-display text-heading text-ink">{en.about.howTitle}</h2>
        <p className="text-body-sm text-ink-2">{en.about.howBody}</p>
      </Card>
      <Card className="flex flex-col gap-2">
        <h2 className="font-display text-heading text-ink">{en.about.areaTitle}</h2>
        <p className="text-body-sm text-ink-2">{en.about.areaBody}</p>
      </Card>
      <Card className="flex flex-col gap-2">
        <h2 className="font-display text-heading text-ink">{en.about.contactTitle}</h2>
        <p className="text-body-sm text-ink-2">{en.about.contactBody}</p>
      </Card>
    </div>
  );
}
