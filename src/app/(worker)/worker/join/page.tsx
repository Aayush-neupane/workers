import type { Metadata } from "next";
import Link from "next/link";
import { AcceptInvite } from "@/components/worker/accept-invite";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getActor } from "@/features/auth/session";
import { getWorkerOnboarding } from "@/features/worker/onboarding";
import { dict } from "@/i18n/server";

export const metadata: Metadata = { title: "Pro invite", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function JoinPage() {
  const t = await dict();
  const actor = await getActor();
  const profile = actor ? await getWorkerOnboarding(actor.userId) : null;

  return (
    <div className="container-page flex max-w-[30rem] flex-col gap-5 py-10">
      <h1 className="font-display text-display-lg text-ink">{t.worker.joinTitle}</h1>

      {!actor ? (
        <Card className="flex flex-col gap-3">
          <p className="text-body-sm text-ink-2">{t.worker.joinSignIn}</p>
          <Link href="/signin?next=/worker/join" className={buttonClasses("primary")}>
            {t.account.signIn}
          </Link>
        </Card>
      ) : (
        <Card className="flex flex-col gap-3">
          <p className="text-body-sm text-ink-2">{t.worker.joinBody}</p>
          {profile ? (
            <Link href="/worker/profile" className={buttonClasses("secondary", "sm")}>
              {t.worker.goToProfile}
            </Link>
          ) : null}
          <AcceptInvite />
        </Card>
      )}
    </div>
  );
}
