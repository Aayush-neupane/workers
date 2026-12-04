import type { Metadata } from "next";
import { DevAccess } from "@/components/app/dev-access";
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
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.worker.profileTitle}</h1>
        <EmptyState
          title={en.account.signIn}
          body={en.worker.notWorker}
          action={{ href: "/signin", label: en.account.signIn }}
        />
      </div>
    );
  }

  const profile = await getWorkerOnboarding(actor.userId);
  if (!profile) {
    return (
      <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.worker.profileTitle}</h1>
        <EmptyState title={en.worker.profileTitle} body={en.worker.notWorker} />
      </div>
    );
  }

  return (
    <div className="container-page flex max-w-[42rem] flex-col gap-5 py-8">
      <OnboardingForm profile={profile} />
      <DevAccess />
    </div>
  );
}
