import type { Metadata } from "next";
import { AvailabilityEditor } from "@/components/worker/availability-editor";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { getAvailability, getWorkerOnboarding } from "@/features/worker/onboarding";
import { en } from "@/i18n/en";

export const metadata: Metadata = { title: "Availability", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WorkerAvailabilityPage() {
  const actor = await getActor();
  if (!actor) {
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.worker.availabilityTitle}</h1>
        <EmptyState
          title={en.account.signIn}
          body={en.worker.notWorker}
          action={{ href: "/signin?next=/worker/availability", label: en.account.signIn }}
        />
      </div>
    );
  }

  const profile = await getWorkerOnboarding(actor.userId);
  if (!profile) {
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.worker.availabilityTitle}</h1>
        <EmptyState title={en.worker.availabilityTitle} body={en.worker.notWorker} />
      </div>
    );
  }

  return (
    <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
      <h1 className="font-display text-display-lg text-ink">{en.worker.availabilityTitle}</h1>
      <AvailabilityEditor initial={await getAvailability(actor.userId)} />
    </div>
  );
}
