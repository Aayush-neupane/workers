import { PortalShell } from "@/components/portal/portal-shell";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isOfficeRoles, PREVIEW_COOKIE } from "@/features/auth/cookies";
import { getProfile } from "@/features/auth/profile";
import { getActor } from "@/features/auth/session";
import { listNotifications } from "@/features/notifications/notifications";
import { safeInternalPath } from "@/lib/paths";

const CUSTOMER_PATH = /^\/(account|bookings|alerts|receipts|rewards|support|quotes)(\/|$|\?)/;

export default async function CustomerLayout({ children }: { children: React.ReactNode }) {
  const [actor, jar] = await Promise.all([getActor(), cookies()]);
  if (!actor) {
    // Prefer the proxy's x-pathname (exact requested path); fall back to the
    // referer, trusting only customer paths there. Never next=/signin*.
    const headerBag = await headers();
    const pathname = headerBag.get("x-pathname");
    let nextPath: string | null = null;
    if (pathname && !pathname.startsWith("/signin")) {
      const safe = safeInternalPath(pathname, "/signin");
      if (safe !== "/signin") nextPath = safe;
    }
    const referer = nextPath ? null : headerBag.get("referer");
    if (referer) {
      try {
        const url = new URL(referer);
        const candidate = `${url.pathname}${url.search}`;
        if (CUSTOMER_PATH.test(candidate)) {
          nextPath = safeInternalPath(candidate, "/signin");
        }
      } catch {
        nextPath = null;
      }
    }
    redirect(
      nextPath && nextPath !== "/signin"
        ? `/signin?next=${encodeURIComponent(nextPath)}`
        : "/signin",
    );
  }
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
