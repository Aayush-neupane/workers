import type { Metadata } from "next";
import { InviteForm } from "@/components/admin/invite-form";
import { EmptyState } from "@/components/ui/empty-state";
import { getActor } from "@/features/auth/session";
import { listServicesForPicker } from "@/features/catalog/catalog";
import { en } from "@/i18n/en";

export const metadata: Metadata = { title: "Pros", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminWorkersPage() {
  const actor = await getActor();
  const isAdmin = actor?.roles.some((role) => role === "ADMIN" || role === "SUPERADMIN") ?? false;

  if (!isAdmin) {
    return (
      <div className="container-page flex max-w-[48rem] flex-col gap-5 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.admin.workersTitle}</h1>
        <EmptyState title={en.admin.workersTitle} body={en.admin.notAdmin} />
      </div>
    );
  }

  const services = await listServicesForPicker();

  return (
    <div className="container-page flex max-w-[48rem] flex-col gap-5 py-8">
      <h1 className="font-display text-display-lg text-ink">{en.admin.workersTitle}</h1>
      <InviteForm services={services} />
    </div>
  );
}
