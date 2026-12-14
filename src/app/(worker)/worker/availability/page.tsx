import type { Metadata } from "next";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { AvailabilityEditor } from "@/components/worker/availability-editor";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { getAvailability, getWorkerOnboarding } from "@/features/worker/onboarding";
import { dict } from "@/i18n/server";

export const metadata: Metadata = { title: "Availability", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WorkerAvailabilityPage() {
  const t = await dict();
  const actor = await getActor();

  if (!actor) {
    return (
      <div className="flex flex-col">
        <PortalPageHero
          eyebrow={t.portal.workerEyebrow}
          title={t.worker.availabilityTitle}
          body={t.worker.availabilityIntro}
        />
        <div className="container-page max-w-[42rem] py-8">
          <EmptyState
            title={t.account.signIn}
            body={t.worker.notWorker}
            action={{ href: "/signin?next=/worker/availability", label: t.account.signIn }}
          />
        </div>
      </div>
    );
  }

  const profile = await getWorkerOnboarding(actor.userId);
  if (!profile) {
    return (
      <div className="flex flex-col">
        <PortalPageHero
          eyebrow={t.portal.workerEyebrow}
          title={t.worker.availabilityTitle}
          body={t.worker.availabilityIntro}
        />
        <div className="container-page max-w-[42rem] py-8">
          <EmptyState title={t.worker.availabilityTitle} body={t.worker.notWorker} />
        </div>
      </div>
    );
  }

  // Verified pros can still edit availability; only review/suspended lock it.
  const locked = ["UNDER_REVIEW", "SUSPENDED"].includes(profile.state);

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={t.portal.workerEyebrow}
        title={t.worker.availabilityTitle}
        body={t.worker.availabilityIntro}
      />
      <div className="container-page max-w-[42rem] py-8">
        <AvailabilityEditor initial={await getAvailability(actor.userId)} locked={locked} />
      </div>
    </div>
  );
}
