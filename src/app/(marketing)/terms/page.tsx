import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/legal-document";
import { en } from "@/i18n/en";

export const metadata: Metadata = { title: "Terms of service" };

export default function TermsPage() {
  return (
    <LegalDocument
      title={en.legal.termsTitle}
      intro={en.legal.termsIntro}
      sections={en.legal.termsSections}
    />
  );
}
