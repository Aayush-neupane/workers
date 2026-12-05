import { PortalShell } from "@/components/portal/portal-shell";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isOfficeRoles, PREVIEW_COOKIE } from "@/features/auth/cookies";
import { getProfile } from "@/features/auth/profile";
import { getActor } from "@/features/auth/session";
import { listNotifications } from "@/features/notifications/notifications";

export default async function CustomerLayout({ children }: { children: React.ReactNode }) {
  const [actor, jar] = await Promise.all([getActor(), cookies()]);
  if (actor && isOfficeRoles(actor.roles) && jar.get(PREVIEW_COOKIE)?.value !== "1") {
    redirect("/admin");
  }
  const [profile, notifications] = await Promise.all([
    actor ? getProfile(actor.userId) : Promise.resolve(null),
    actor ? listNotifications(actor.userId) : Promise.resolve([]),
  ]);

  return (
    <PortalShell
      role="customer"
      name={profile?.name}
      phone={profile?.phone}
      notifications={notifications}
    >
      {children}
    </PortalShell>
  );
}
