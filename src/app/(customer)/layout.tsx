import { PortalShell } from "@/components/portal/portal-shell";
import { getProfile } from "@/features/auth/profile";
import { getActor } from "@/features/auth/session";
import { listNotifications } from "@/features/notifications/notifications";

export default async function CustomerLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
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
