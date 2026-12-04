import type { Metadata } from "next";
import { DevAccess } from "@/components/app/dev-access";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { OnboardingForm } from "@/components/worker/onboarding-form";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { getWorkerOnboarding } from "@/features/worker/onboarding";
import { en } from "@/i18n/en";

export const metadata: Metadata = { title: "Pro profile", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WorkerProfilePage() {
  const actor = await getActor();

  if (!actor) {
    return (
      <div className="flex flex-col">
        <PortalPageHero
          eyebrow={en.portal.workerEyebrow}
          title={en.worker.profileTitle}
          body="Verification, documents, payout details and the public pro profile."
        />
        <div className="container-page max-w-[42rem] py-8">
          <EmptyState
            title={en.account.signIn}
            body={en.worker.notWorker}
            action={{ href: "/signin?next=/worker/profile", label: en.account.signIn }}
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
          title={en.worker.profileTitle}
          body="Verification, documents, payout details and the public pro profile."
        />
        <div className="container-page max-w-[42rem] py-8">
          <EmptyState title={en.worker.profileTitle} body={en.worker.notWorker} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={en.portal.workerEyebrow}
        title={en.worker.profileTitle}
        body="Verification, documents, payout details and the public pro profile."
      />
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <OnboardingForm profile={profile} />
        <DevAccess />
      </div>
    </div>
  );
}
