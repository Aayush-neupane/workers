import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/app/sign-in-form";
import { getActor } from "@/features/auth/session";
import { en } from "@/i18n/en";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

export default async function SignInPage() {
  const actor = await getActor();
  if (actor) redirect("/account");

  return (
    <div className="container-page flex max-w-[30rem] flex-col gap-6 py-10 md:py-16">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-display-lg text-ink">{en.auth.signInTitle}</h1>
        <p className="text-body text-ink-2">{en.auth.signInIntro}</p>
      </div>

      <SignInForm />

      <p className="text-caption text-muted">{en.auth.consentNote}</p>
    </div>
  );
}
