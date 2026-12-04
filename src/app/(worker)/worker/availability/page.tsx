import type { Metadata } from "next";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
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
      <div className="flex flex-col">
        <PortalPageHero
          eyebrow={en.portal.workerEyebrow}
          title={en.worker.availabilityTitle}
          body={en.worker.availabilityIntro}
        />
        <div className="container-page max-w-[42rem] py-8">
          <EmptyState
            title={en.account.signIn}
            body={en.worker.notWorker}
            action={{ href: "/signin?next=/worker/availability", label: en.account.signIn }}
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
          eyebrow={en.portal.workerEyebrow}
          title={en.worker.availabilityTitle}
          body={en.worker.availabilityIntro}
        />
        <div className="container-page max-w-[42rem] py-8">
          <EmptyState title={en.worker.availabilityTitle} body={en.worker.notWorker} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={en.portal.workerEyebrow}
        title={en.worker.availabilityTitle}
        body={en.worker.availabilityIntro}
      />
      <div className="container-page max-w-[42rem] py-8">
        <AvailabilityEditor initial={await getAvailability(actor.userId)} />
      </div>
    </div>
  );
}
