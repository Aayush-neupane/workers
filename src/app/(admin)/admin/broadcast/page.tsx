import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { BroadcastForm } from "@/components/admin/broadcast-form";
import { Card } from "@/components/ui/card";
import { broadcastCounts } from "@/features/admin/broadcast";
import { pageActor } from "@/features/admin/guard";
import { dict } from "@/i18n/server";

export const metadata: Metadata = { title: "Broadcast", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminBroadcastPage() {
  const t = await dict();
  const actor = await pageActor("broadcast.send");
  if (!actor) return <AdminForbidden title={t.admin.broadcastTitle} />;

  const counts = await broadcastCounts();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={t.admin.broadcastTitle} intro={t.admin.broadcastIntro} />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <BroadcastForm counts={counts} />

        <Card className="flex h-fit flex-col gap-3">
          <h2 className="font-display text-heading text-ink">{t.admin.broadcastAudience}</h2>
          <dl className="flex flex-col divide-y divide-line">
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="text-body-sm text-ink-2">{t.admin.broadcastCustomers}</dt>
              <dd className="font-mono tabular text-body-sm text-ink">{counts.customers}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="text-body-sm text-ink-2">{t.admin.broadcastPros}</dt>
              <dd className="font-mono tabular text-body-sm text-ink">{counts.pros}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="text-body-sm text-ink-2">{t.admin.broadcastEveryone}</dt>
              <dd className="font-mono tabular text-body-sm text-ink">{counts.everyone}</dd>
            </div>
          </dl>
          <p className="text-caption text-muted">{t.admin.broadcastHow}</p>
        </Card>
      </div>
    </div>
  );
}
