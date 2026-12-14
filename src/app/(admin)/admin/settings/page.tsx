import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { SettingsForm } from "@/components/admin/settings-form";
import { MfaSetupCard } from "@/components/admin/mfa-setup-card";
import { pageActor } from "@/features/admin/guard";
import { isMfaEnabled } from "@/features/auth/mfa";
import { can } from "@/features/admin/permissions";
import { getAdminSettings } from "@/features/admin/settings";
import { formatNpr } from "@/lib/money";
import { dict } from "@/i18n/server";

export const metadata: Metadata = { title: "Settings", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const t = await dict();
  const actor = await pageActor("settings.view");
  if (!actor) return <AdminForbidden title={t.admin.settingsTitle} />;

  const settings = await getAdminSettings();
  const canEdit = can(actor.roles, "settings.edit");
  const mfaEnabled = await isMfaEnabled(actor.userId);

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={t.admin.settingsTitle} intro={t.admin.settingsIntro} />
      {canEdit ? (
        <SettingsForm
          commissionBps={settings.commissionBps}
          quoteThresholdPaisa={settings.quoteThresholdPaisa}
          featureFlags={settings.featureFlags}
          city={settings.city}
          wards={settings.wards}
        />
      ) : (
        <dl className="grid gap-3 rounded-card border border-line bg-surface p-4 sm:grid-cols-2">
          <div>
            <dt className="text-caption text-muted">{t.admin.settingsCommission}</dt>
            <dd className="font-mono tabular text-ink">{settings.commissionBps}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted">{t.admin.settingsQuoteThreshold}</dt>
            <dd className="font-mono tabular text-ink">{formatNpr(settings.quoteThresholdPaisa)}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-caption text-muted">{t.admin.settingsCity}</dt>
            <dd className="text-body-sm text-ink">
              {settings.city.name} · {t.admin.settingsWards}: {settings.wards.join(", ")}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-caption text-muted">{t.admin.settingsFlags}</dt>
            <dd className="text-body-sm text-ink">
              {Object.entries(settings.featureFlags)
                .filter(([, enabled]) => enabled)
                .map(([flag]) => flag)
                .join(", ") || "—"}
            </dd>
          </div>
        </dl>
      )}
      <MfaSetupCard enabled={mfaEnabled} />
    </div>
  );
}
