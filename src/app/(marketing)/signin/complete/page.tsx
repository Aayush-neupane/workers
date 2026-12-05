import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { GoogleCompleteForm } from "@/components/app/google-complete-form";
import { getActor } from "@/features/auth/session";
import { landingPath } from "@/features/admin/permissions";
import { dict } from "@/i18n/server";
import { safeInternalPath } from "@/lib/paths";

export const metadata: Metadata = { title: "Finish sign in", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Search = Promise<{ next?: string }>;

export default async function GoogleCompletePage({ searchParams }: { searchParams: Search }) {
  const t = await dict();
  const { next } = await searchParams;
  const target = safeInternalPath(next);

  const actor = await getActor();
  if (actor) redirect((landingPath(actor.roles) ?? target) as never);

  return (
    <div className="container-page flex max-w-[30rem] flex-col gap-6 py-12 md:py-20">
      <div className="flex flex-col gap-2">
        <h1 className="text-[32px] leading-[1.1] font-semibold tracking-[-0.03em] text-ink md:text-[40px]">
          {t.auth.googleCompleteTitle}
        </h1>
        <p className="text-body text-ink-2">{t.auth.googleCompleteIntro}</p>
      </div>

      <Card className="flex flex-col gap-3">
        <GoogleCompleteForm next={target} />
      </Card>

      <p className="text-caption text-muted">
        {t.auth.googleHaveAccount}{" "}
        <Link href="/signin?method=phone" className="font-medium underline underline-offset-4">
          {t.auth.googleUsePhone}
        </Link>
      </p>
    </div>
  );
}
