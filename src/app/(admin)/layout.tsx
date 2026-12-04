import { AdminShell } from "@/components/admin/admin-shell";
import { SiteHeader } from "@/components/app/site-header";
import { devLoginEnabled } from "@/features/auth/dev-bypass";
import { getActor } from "@/features/auth/session";
import { adminNav } from "@/features/admin/navigation";
import { dict } from "@/i18n/server";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  const items = actor ? adminNav(actor.roles, await dict()) : [];

  if (items.length === 0) {
    return (
      <>
        <SiteHeader />
        <main id="main" className="flex-1 pb-8">
          {children}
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
