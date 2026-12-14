import { PortalShell } from "@/components/portal/portal-shell";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isOfficeRoles, PREVIEW_COOKIE } from "@/features/auth/cookies";
import { getProfile } from "@/features/auth/profile";
import { getActor } from "@/features/auth/session";
import { getWorkerOnboarding } from "@/features/worker/onboarding";
import { listNotifications } from "@/features/notifications/notifications";

export default async function WorkerLayout({ children }: { children: React.ReactNode }) {
  const [actor, jar] = await Promise.all([getActor(), cookies()]);
  const isPreview = jar.get(PREVIEW_COOKIE)?.value === "1";
  if (actor && isOfficeRoles(actor.roles) && !isPreview) {
    redirect("/admin");
  }
  if (!actor) redirect("/signin?next=/worker/join");

  const [profile, workerProfile] = await Promise.all([
    getProfile(actor.userId).catch(() => null),
    getWorkerOnboarding(actor.userId),
  ]);
  if (!profile) redirect("/signin?next=/worker/join");

  // A server layout cannot see the current pathname, so the join exception
  // is detected from the referer: a signed-in actor with no worker profile
  // is sent to /worker/join, except when coming from /worker/join itself or
  // when there is no referer (direct visit falls back to allowing the
  // signed-in actor through; the join page and each sibling page keep their
  // own guards). Allowing through when the referer is absent also prevents
  // a redirect loop on /worker/join.
  if (!workerProfile && !isPreview) {
    const referer = (await headers()).get("referer") ?? "";
    const onJoin = referer.includes("/worker/join");
    if (referer.includes("/worker/") && !onJoin) redirect("/worker/join");
  }

  const notifications = await listNotifications(actor.userId);

  return (
    <PortalShell
      role="worker"
      name={profile?.name}
      phone={profile?.phone}
      notifications={notifications}
    >
      {children}
    </PortalShell>
  );
}
