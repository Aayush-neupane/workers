import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { brand } from "@/config/brand";
import { photos } from "@/config/photos";
import { Card } from "@/components/ui/card";
import { DevAccess } from "@/components/app/dev-access";
import { GoogleButton } from "@/components/app/google-button";
import { SignInForm } from "@/components/app/sign-in-form";
import { getActor } from "@/features/auth/session";
import { landingPath } from "@/features/admin/permissions";
import { googleConfigured } from "@/features/auth/google";
import { dict } from "@/i18n/server";
import { safeInternalPath } from "@/lib/paths";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

type Search = Promise<{ next?: string; method?: string; google?: string }>;

const GOOGLE_ERRORS = ["off", "csrf", "cancelled", "missing", "failed", "suspended"] as const;

/**
 * Google-first sign-in. Phone OTP is retired from the UI but fully kept:
 * the API routes and `SignInForm` stay, reachable via `?method=phone`.
 */
export default async function SignInPage({ searchParams }: { searchParams: Search }) {
  const t = await dict();
  const params = await searchParams;
  const target = safeInternalPath(params.next);
  const usePhone = params.method === "phone";
  const googleError =
    typeof params.google === "string" &&
    (GOOGLE_ERRORS as readonly string[]).includes(params.google)
      ? params.google
      : null;

  const actor = await getActor();
  if (actor) redirect((landingPath(actor.roles) ?? target) as never);

  const googleOn = googleConfigured();

  return (
    <div className="container-page grid gap-10 py-10 md:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:items-center lg:gap-16">
      <div className="flex max-w-[30rem] flex-col gap-6">
        <div className="flex flex-col gap-2">
          <p className="mono-label flex items-center gap-2 text-brand-700">
            <span aria-hidden="true" className="h-px w-7 bg-brand-700/40" />
            {t.auth.location}
          </p>
          <h1 className="text-[32px] leading-[1.06] font-semibold tracking-[-0.035em] text-ink md:text-[44px]">
            {t.auth.signInTitle}
          </h1>
          <p className="max-w-[42ch] text-body text-ink-2">{t.auth.signInIntro}</p>
        </div>

        {usePhone ? (
          <Card className="flex flex-col gap-3">
            <SignInForm next={target} />
            <Link
              href={`/signin?next=${encodeURIComponent(target)}`}
              className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
            >
              {t.auth.googleBack}
            </Link>
          </Card>
        ) : (
          <Card className="flex flex-col gap-3">
            {googleError ? (
              <p role="alert" className="text-body-sm text-danger">
                {t.auth.googleErrors[googleError as keyof typeof t.auth.googleErrors]}
              </p>
            ) : null}
            {googleOn ? (
              <>
                <GoogleButton t={t} next={target} />
                <p className="text-caption text-muted">{t.auth.googleNote}</p>
              </>
            ) : (
              <p role="status" className="text-body-sm text-ink-2">
                {t.auth.googleOffNotice}
              </p>
            )}
            <Link
              href={`/signin?method=phone&next=${encodeURIComponent(target)}`}
              className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
            >
              {t.auth.googleUsePhone}
            </Link>
          </Card>
        )}

        <p className="text-caption text-muted">{t.auth.consentNote}</p>

        <DevAccess />
      </div>

      <div className="relative hidden min-h-[560px] overflow-hidden rounded-[2rem] border border-line bg-surface-2 lg:block">
        <Image
          src={photos.about}
          alt="A street in Damak"
          fill
          loading="lazy"
          sizes="(max-width: 1023px) 0vw, 520px"
          className="object-cover"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-brand-900/85 via-brand-900/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-7 text-white">
          <p className="mono-label text-brick-300">{brand.name}</p>
          <p className="max-w-[18ch] font-display text-[28px] leading-[1.08] font-semibold tracking-[-0.035em]">
            {brand.promise}
          </p>
          <p className="text-[13px] text-white/70">
            {t.footer.phoneLabel} {brand.supportPhone}
          </p>
        </div>
      </div>
    </div>
  );
}
