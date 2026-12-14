import { redirect } from "next/navigation";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminShell } from "@/components/admin/admin-shell";
import { SiteHeader } from "@/components/app/site-header";
import { devLoginEnabled } from "@/features/auth/dev-bypass";
import { getActor } from "@/features/auth/session";
import { adminNav } from "@/features/admin/navigation";
import { dict } from "@/i18n/server";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  // Fail closed: no actor is sent to sign-in; a signed-in actor without
  // office nav sees the forbidden panel instead of the page under SiteHeader.
  if (!actor) redirect("/signin?next=/admin");
  const t = await dict();
  const items = adminNav(actor.roles, t);

  if (items.length === 0) {
    return (
      <>
        <SiteHeader />
        <main id="main" className="flex-1 pb-8">
          <div className="container-page py-8">
            <AdminForbidden title={t.admin.dashboardTitle} />
          </div>
        </main>
      </>
    );
  }

  return (
    <AdminShell items={items} dev={devLoginEnabled()}>
      {children}
    </AdminShell>
  );
}
