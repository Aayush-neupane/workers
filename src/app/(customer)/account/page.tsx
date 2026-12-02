import type { Metadata } from "next";
import { en } from "@/i18n/en";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <div className="container-page flex flex-col gap-6 py-8">
      <h1 className="font-display text-display-lg text-ink">{en.account.heading}</h1>
      <p className="max-w-[38rem] text-body text-ink-2">{en.account.signedOut}</p>
    </div>
  );
}
