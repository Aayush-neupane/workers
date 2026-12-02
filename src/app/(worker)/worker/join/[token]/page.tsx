import type { Metadata } from "next";
import Link from "next/link";
import { AcceptInvite } from "@/components/worker/accept-invite";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getActor } from "@/features/auth/session";
import { getPrisma } from "@/lib/db";
import { sha256Hex } from "@/lib/crypto";
import { inviteExpired } from "@/features/worker/onboarding";
import { en } from "@/i18n/en";

export const metadata: Metadata = { title: "Pro invite", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Params = Promise<{ token: string }>;

export default async function JoinPage({ params }: { params: Params }) {
  const { token } = await params;
  const actor = await getActor();

  const invite = await getPrisma().workerInvite.findUnique({
    where: { tokenHash: sha256Hex(token) },
    select: { name: true, acceptedAt: true, expiresAt: true },
  });

  const expired = invite ? inviteExpired(invite.expiresAt) : false;

  return (
    <div className="container-page flex max-w-[30rem] flex-col gap-5 py-10">
      <h1 className="font-display text-display-lg text-ink">{en.worker.joinTitle}</h1>

      {!invite ? (
        <Card>
          <p className="text-body-sm text-ink-2">{en.worker.notWorker}</p>
        </Card>
      ) : (
        <Card className="flex flex-col gap-3">
          <p className="text-body text-ink">{invite.name}</p>
          <p className="text-body-sm text-ink-2">{en.worker.joinBody}</p>

          {invite.acceptedAt ? (
            <Link href="/worker/profile" className={buttonClasses("primary")}>
              {en.worker.goToProfile}
            </Link>
          ) : expired ? (
            <p className="text-body-sm text-danger">{en.worker.rejected}</p>
          ) : actor ? (
            <AcceptInvite token={token} />
          ) : (
            <>
              <p className="text-body-sm text-ink-2">{en.worker.joinSignIn}</p>
              <Link
                href={`/signin?next=/worker/join/${encodeURIComponent(token)}`}
                className={buttonClasses("primary")}
              >
                {en.account.signIn}
              </Link>
            </>
          )}
        </Card>
      )}
    </div>
  );
}
