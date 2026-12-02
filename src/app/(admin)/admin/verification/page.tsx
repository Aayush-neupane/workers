import type { Metadata } from "next";
import { VerificationCard } from "@/components/admin/verification-card";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { isVerificationRole, listVerificationQueue } from "@/features/worker/onboarding";
import { en } from "@/i18n/en";

export const metadata: Metadata = { title: "Verification", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function VerificationPage() {
  const actor = await getActor();
  if (!actor || !isVerificationRole(actor.roles)) {
    return (
      <div className="container-page flex max-w-[48rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.admin.verificationTitle}</h1>
        <EmptyState title={en.admin.verificationTitle} body={en.admin.notAdmin} />
      </div>
    );
  }

  const queue = await listVerificationQueue();

  return (
    <div className="container-page flex max-w-[48rem] flex-col gap-6 py-8">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-display-lg text-ink">{en.admin.verificationTitle}</h1>
        <p className="text-body-sm text-ink-2">{en.admin.verificationIntro}</p>
      </div>

      {queue.length === 0 ? (
        <EmptyState title={en.admin.allCaughtUp} body={en.admin.verificationEmpty} />
      ) : (
        <ul className="flex flex-col gap-3">
          {queue.map((worker) => (
            <li key={worker.workerId}>
              <VerificationCard worker={worker} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
