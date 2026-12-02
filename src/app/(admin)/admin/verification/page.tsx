import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { VerificationCard } from "@/components/admin/verification-card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageActor } from "@/features/admin/guard";
import { listVerificationQueue } from "@/features/worker/onboarding";
import { en } from "@/i18n/en";

export const metadata: Metadata = { title: "Verification", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function VerificationPage() {
  const actor = await pageActor("workers.verify");
  if (!actor) return <AdminForbidden title={en.admin.verificationTitle} />;

  const queue = await listVerificationQueue();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={en.admin.verificationTitle} intro={en.admin.verificationIntro} />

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
