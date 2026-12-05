import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { MfaForm } from "@/components/app/mfa-form";
import { getActor } from "@/features/auth/session";
import { landingPath } from "@/features/admin/permissions";
import { MFA_COOKIE, openMfaTicket } from "@/features/auth/mfa";
import { dict } from "@/i18n/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Two-step sign in",
  robots: { index: false, follow: false },
};

export default async function MfaPage() {
  const t = await dict();
  const jar = await cookies();
  const sealed = jar.get(MFA_COOKIE)?.value;
  if (!sealed) redirect("/signin");

  let pending: { userId: string; next: string | null };
  try {
    pending = openMfaTicket(sealed);
  } catch {
    redirect("/signin");
  }

  const actor = await getActor();
  if (actor) redirect((landingPath(actor.roles) ?? pending.next ?? "/account") as never);

  return (
    <div className="container-page flex max-w-[30rem] flex-col gap-6 py-12 md:py-20">
      <div className="flex flex-col gap-2">
        <h1 className="text-[32px] leading-[1.1] font-semibold tracking-[-0.03em] text-ink md:text-[40px]">
          {t.auth.mfaTitle}
        </h1>
        <p className="text-body text-ink-2">{t.auth.mfaIntro}</p>
      </div>

      <Card className="flex flex-col gap-3">
        <MfaForm />
      </Card>
    </div>
  );
}
