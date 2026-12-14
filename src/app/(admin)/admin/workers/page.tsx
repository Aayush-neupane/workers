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
import { listCategories } from "@/features/catalog/catalog";
import { tierFor, type ProTier } from "@/features/worker/tiers";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";

export const metadata: Metadata = { title: "Pros", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminWorkersPage() {
  const t = await dict();
  const actor = await pageActor("workers.view");
  if (!actor) return <AdminForbidden title={t.admin.workersTitle} />;

  const [workers, categories] = await Promise.all([
    listAdminWorkers(),
    can(actor.roles, "workers.invite") ? listCategories() : Promise.resolve([]),
  ]);

  const canFinance = can(actor.roles, "finance.view");
  const tierLabel: Record<ProTier, string> = {
    new: t.admin.tierNew,
    rising: t.admin.tierRising,
    trusted: t.admin.tierTrusted,
    top: t.admin.tierTop,
  };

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
                {canFinance ? <Th right>{t.admin.tableDue}</Th> : null}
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
                      {t.worker.stateLabels[worker.state as keyof typeof t.worker.stateLabels] ??
                        worker.state}
                      {worker.isActive ? "" : ` · ${t.admin.workerInactive}`}
                    </Badge>
                  </Td>
                  <Td mono>
                    {worker.completedJobs}
                    <span className="block text-caption font-normal text-muted">
                      {tierLabel[tierFor(worker.completedJobs)]}
                    </span>
                  </Td>
                  {canFinance ? (
                    <Td mono right>
                      {formatNpr(worker.openCommissionPaisa)}
                    </Td>
                  ) : null}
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
                      {t.worker.stateLabels[worker.state as keyof typeof t.worker.stateLabels] ??
                        worker.state}
                    </Badge>
                  </span>
                  <span className="text-body-sm text-ink-2">{worker.phone}</span>
                  <span className="text-caption text-muted">{worker.services.join(", ") || "—"}</span>
                  <span className="flex items-center justify-between gap-2 text-caption text-muted">
                    <span>
                      {worker.completedJobs} {t.quotes.jobsLabel} ·{" "}
                      {tierLabel[tierFor(worker.completedJobs)]}
                    </span>
                    {canFinance ? (
                      <span>
                        {formatNpr(worker.openCommissionPaisa)}{" "}
                        {t.admin.tableDue.toLowerCase()}
                      </span>
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {categories.length > 0 ? <InviteForm categories={categories} /> : null}
    </div>
  );
}
