import { BottomNav } from "@/components/app/bottom-nav";
import { PwaManager } from "@/components/app/pwa-manager";
import { PortalHeader, type PortalRole } from "@/components/portal/portal-header";
import { WorkerNav } from "@/components/worker/worker-nav";
import type { NotificationView } from "@/features/notifications/notifications";

/**
 * Logged-in shell. The public marketing header never appears here; role,
 * account menu and notification bell come from the actor.
 */
export function PortalShell({
  role,
  name,
  phone,
  notifications,
  children,
}: {
  role: PortalRole;
  name?: string | null;
  phone?: string | null;
  notifications: NotificationView[];
  children: React.ReactNode;
}) {
  const unread = notifications.filter((notification) => !notification.readAt).length;

  return (
    <div className="portal flex min-h-dvh flex-col bg-paper text-ink">
      <PortalHeader
        role={role}
        name={name}
        phone={phone}
        notifications={notifications}
        unread={unread}
      />
      <main
        id="main"
        className="flex-1 pb-[calc(var(--layout-bottom-nav-height)+env(safe-area-inset-bottom)+1rem)]"
      >
        {children}
      </main>
      {role === "worker" ? <WorkerNav /> : <BottomNav />}
      <PwaManager />
    </div>
  );
}
