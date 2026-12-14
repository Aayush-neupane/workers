import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { StaffRoleForm } from "@/components/admin/staff-role-form";
import { StaffCreateForm } from "@/components/admin/staff-create-form";
import { EmptyState } from "@/components/ui/empty-state";
import { pageActor } from "@/features/admin/guard";
import { listStaff } from "@/features/admin/staff";
import { dict } from "@/i18n/server";

export const metadata: Metadata = { title: "Staff", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminStaffPage() {
  const actor = await pageActor("staff.manage");
  const t = await dict();
  if (!actor) return <AdminForbidden title={t.admin.staffTitle} />;

  const staff = await listStaff();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={t.admin.staffTitle}
        intro={t.admin.staffIntro}
        action={{ href: "#add-staff", label: t.admin.staffAdd }}
      />

      <div id="add-staff" className="scroll-mt-6">
        <StaffCreateForm canGrantSuperadmin={actor.roles.includes("SUPERADMIN")} />
      </div>

      {staff.length === 0 ? (
        <EmptyState title={t.admin.staffTitle} body={t.admin.staffEmpty} />
      ) : (
        <>
          <p className="text-caption text-muted">
            {t.admin.showingLatest.replace("{count}", String(staff.length))}
          </p>
          <ul className="flex flex-col gap-3">
          {staff.map((member) => (
            <li key={member.id}>
              <StaffRoleForm staff={member} />
            </li>
          ))}
          </ul>
        </>
      )}
    </div>
  );
}
