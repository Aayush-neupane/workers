import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/legal-document";
import { en } from "@/i18n/en";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <LegalDocument
      title={en.legal.privacyTitle}
      intro={en.legal.privacyIntro}
      sections={en.legal.privacySections}
    />
  );
}
