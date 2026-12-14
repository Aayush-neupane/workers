import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/legal-document";
import { dict } from "@/i18n/server";

export const metadata: Metadata = {
  title: "Terms of service",
  alternates: { canonical: "/terms" },
  openGraph: { url: "/terms", title: "Terms of service" },
};

export default async function TermsPage() {
  const t = await dict();
  return (
    <LegalDocument
      title={t.legal.termsTitle}
      intro={t.legal.termsIntro}
      sections={t.legal.termsSections}
    />
  );
}
