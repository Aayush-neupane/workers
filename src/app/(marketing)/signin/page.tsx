import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DevAccess } from "@/components/app/dev-access";
import { SignInForm } from "@/components/app/sign-in-form";
import { getActor } from "@/features/auth/session";
import { dict } from "@/i18n/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

/** Only same-site paths are accepted, so `next` cannot become an open redirect. */
function safeNext(value: string | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/account";
  return value;
}

type Search = Promise<{ next?: string }>;

export default async function SignInPage({ searchParams }: { searchParams: Search }) {
  const t = await dict();
  const { next } = await searchParams;
  const target = safeNext(next);

  const actor = await getActor();
  if (actor) redirect(target as never);

  return (
    <div className="container-page flex max-w-[30rem] flex-col gap-6 py-12 md:py-20">
      <div className="flex flex-col gap-2">
        <h1 className="text-[32px] leading-[1.1] font-semibold tracking-[-0.03em] text-ink md:text-[40px]">
          {t.auth.signInTitle}
        </h1>
        <p className="text-body text-ink-2">{t.auth.signInIntro}</p>
      </div>

      <SignInForm next={target} />

      <p className="text-caption text-muted">{t.auth.consentNote}</p>

      <DevAccess />
    </div>
  );
}
