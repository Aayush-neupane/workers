import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/legal-document";
import { dict } from "@/i18n/server";

export const metadata: Metadata = {
  title: "Privacy policy",
  alternates: { canonical: "/privacy" },
  openGraph: { url: "/privacy", title: "Privacy policy" },
};

export default async function PrivacyPage() {
  const t = await dict();
  return (
    <LegalDocument
      title={t.legal.privacyTitle}
      intro={t.legal.privacyIntro}
      sections={t.legal.privacySections}
    />
  );
}
