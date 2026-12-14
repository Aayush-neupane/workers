import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Table, Td, Th } from "@/components/admin/table";
import { EmptyState } from "@/components/ui/empty-state";
import { pageActor } from "@/features/admin/guard";
import { listAudit } from "@/features/admin/audit";
import { dict } from "@/i18n/server";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Audit log", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminAuditPage() {
  const t = await dict();
  const actor = await pageActor("audit.view");
  if (!actor) return <AdminForbidden title={t.admin.auditTitle} />;

  const entries = await listAudit();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={t.admin.auditTitle} intro={t.admin.auditIntro} />

      {entries.length === 0 ? (
        <EmptyState title={t.admin.auditTitle} body={t.admin.auditEmpty} />
      ) : (
        <>
          <p className="text-caption text-muted">
            {t.admin.showingLatest.replace("{count}", String(entries.length))}
          </p>
          <Table label={t.admin.auditTitle}>
            <thead>
              <tr>
                <Th>{t.admin.auditActor}</Th>
                <Th>{t.admin.auditAction}</Th>
                <Th>{t.admin.auditEntity}</Th>
                <Th>{t.admin.auditReason}</Th>
                <Th>{t.admin.auditWhen}</Th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <Td>{entry.actorName}</Td>
                  <Td mono>{entry.action}</Td>
                  <Td>
                    {entry.entityType}
                    <span className="block font-mono text-caption text-muted">{entry.entityId}</span>
                  </Td>
                  <Td>{entry.reason ?? "—"}</Td>
                  <Td>{formatDateTime(new Date(entry.createdAt))}</Td>
                </tr>
              ))}
            </tbody>
          </Table>

          <ul className="flex flex-col gap-2 md:hidden">
            {entries.map((entry) => (
              <li key={entry.id} className="rounded-card border border-line bg-surface p-3">
                <p className="flex items-center justify-between gap-2 text-body-sm text-ink">
                  <span className="font-mono">{entry.action}</span>
                  <span className="text-caption text-muted">{formatDateTime(new Date(entry.createdAt))}</span>
                </p>
                <p className="text-caption text-muted">
                  {entry.actorName} · {entry.entityType}
                </p>
                {entry.reason ? <p className="text-caption text-ink-2">{entry.reason}</p> : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
