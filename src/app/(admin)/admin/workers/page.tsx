import type { Metadata } from "next";
import Link from "next/link";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Table, Td, Th } from "@/components/admin/table";
import { InviteForm } from "@/components/admin/invite-form";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { pageActor } from "@/features/admin/guard";
import { can } from "@/features/admin/permissions";
import { listAdminWorkers } from "@/features/admin/workers";
import { listServicesForPicker } from "@/features/catalog/catalog";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";

export const metadata: Metadata = { title: "Pros", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function stateLabel(state: string): string {
  const text = state.replaceAll("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export default async function AdminWorkersPage() {
  const t = await dict();
  const actor = await pageActor("workers.view");
  if (!actor) return <AdminForbidden title={t.admin.workersTitle} />;

  const [workers, services] = await Promise.all([
    listAdminWorkers(),
    can(actor.roles, "workers.invite") ? listServicesForPicker() : Promise.resolve([]),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={t.admin.workersTitle} intro={t.admin.workersIntro} />

      {workers.length === 0 ? (
        <EmptyState title={t.admin.workersTitle} body={t.admin.workersEmpty} />
      ) : (
        <>
          <Table label={t.admin.workersTitle}>
            <thead>
              <tr>
                <Th>{t.admin.tableWorker}</Th>
                <Th>{t.admin.tablePhone}</Th>
                <Th>{t.admin.tableServices}</Th>
                <Th>{t.admin.tableState}</Th>
                <Th>{t.admin.tableJobs}</Th>
                <Th right>{t.admin.tableDue}</Th>
              </tr>
            </thead>
            <tbody>
              {workers.map((worker) => (
                <tr key={worker.id}>
                  <Td>
                    <Link
                      href={`/admin/workers/${worker.id}` as never}
                      className="inline-flex min-h-11 items-center underline underline-offset-4"
                    >
                      {worker.name}
                    </Link>
                  </Td>
                  <Td mono>{worker.phone}</Td>
                  <Td>{worker.services.join(", ") || "—"}</Td>
                  <Td>
                    <Badge tone={worker.state === "VERIFIED" ? "success" : worker.state === "SUSPENDED" ? "accent" : "neutral"}>
                      {stateLabel(worker.state)}
                      {worker.isActive ? "" : " · inactive"}
                    </Badge>
                  </Td>
                  <Td mono>{worker.completedJobs}</Td>
                  <Td mono right>
                    {formatNpr(worker.openCommissionPaisa)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>

          <ul className="flex flex-col gap-3 md:hidden">
            {workers.map((worker) => (
              <li key={worker.id}>
                <Link
                  href={`/admin/workers/${worker.id}` as never}
                  className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-display text-heading text-ink">{worker.name}</span>
                    <Badge tone={worker.state === "VERIFIED" ? "success" : worker.state === "SUSPENDED" ? "accent" : "neutral"}>
                      {stateLabel(worker.state)}
                    </Badge>
                  </span>
                  <span className="text-body-sm text-ink-2">{worker.phone}</span>
                  <span className="text-caption text-muted">{worker.services.join(", ") || "—"}</span>
                  <span className="flex items-center justify-between gap-2 text-caption text-muted">
                    <span>{worker.completedJobs} jobs</span>
                    <span>{formatNpr(worker.openCommissionPaisa)} due</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {services.length > 0 ? <InviteForm services={services} /> : null}
    </div>
  );
}
