import type { Metadata } from "next";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Card } from "@/components/ui/card";
import { pageActor } from "@/features/admin/guard";
import { getRewardsOverview } from "@/features/admin/rewards";
import { dict } from "@/i18n/server";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Rewards", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="flex min-w-0 flex-col gap-1 p-4">
      <span className="mono-label text-muted">{label}</span>
      <span className="font-display text-title leading-none font-semibold tabular text-ink">{value}</span>
    </Card>
  );
}

export default async function AdminRewardsPage() {
  const t = await dict();
  const actor = await pageActor("finance.view");
  if (!actor) return <AdminForbidden title={t.admin.rewardsTitle} />;

  const data = await getRewardsOverview();
  const kindLabels: Record<string, string> = {
    EARN: t.admin.rewardsEarned,
    REDEEM: t.admin.rewardsRedeemed,
    BONUS: t.admin.rewardsBonus,
  };

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={t.admin.rewardsTitle} intro={t.admin.rewardsIntro} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t.admin.rewardsOutstanding} value={`${data.outstandingPoints} ${t.admin.rewardsPoints}`} />
        <Stat label={t.admin.rewardsEarned} value={`${data.earnedPoints} ${t.admin.rewardsPoints}`} />
        <Stat label={t.admin.rewardsRedeemed} value={`${data.redeemedPoints} ${t.admin.rewardsPoints}`} />
        <Stat label={t.admin.rewardsAccounts} value={String(data.accountsWithPoints)} />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <Card className="flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{t.admin.rewardsReferrals}</h2>
          <dl className="flex flex-col divide-y divide-line">
            {[
              [t.admin.rewardsCodes, data.referrals.codes],
              [t.admin.rewardsUses, data.referrals.uses],
              [t.admin.rewardsRewarded, data.referrals.rewarded],
              [t.admin.rewardsPending, data.referrals.pending],
              [
                t.admin.rewardsBonus,
                `${data.referrals.bonusPoints} ${t.admin.rewardsPoints}`,
              ],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex items-center justify-between gap-3 py-2">
                <dt className="text-body-sm text-ink-2">{label}</dt>
                <dd className="font-mono tabular text-body-sm text-ink">{value}</dd>
              </div>
            ))}
          </dl>

          <h3 className="mt-2 font-display text-heading text-ink">{t.admin.rewardsLeaders}</h3>
          {data.topReferrers.length === 0 ? (
            <p className="text-body-sm text-ink-2">{t.admin.rewardsLeadersEmpty}</p>
          ) : (
            <ol className="flex list-decimal flex-col gap-1 pl-5">
              {data.topReferrers.map((row) => (
                // No stable id on this row yet (feature glue: add referralCodeId).
                <li key={`${row.name}-${row.rewarded}-${row.uses}`} className="py-1 text-body-sm text-ink">
                  {row.name} · {row.rewarded}/{row.uses} {t.admin.rewardsRewarded.toLowerCase()}
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card className="flex flex-col gap-2">
          <h2 className="font-display text-heading text-ink">{t.admin.rewardsRecent}</h2>
          {data.recent.length === 0 ? (
            <p className="text-body-sm text-ink-2">{t.admin.rewardsEmpty}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {data.recent.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-body-sm text-ink">{row.userName}</span>
                    <span className="text-caption text-muted">
                      {kindLabels[row.kind] ?? row.kind}{" "}
                      · {row.reason || "—"}
                    </span>
                  </span>
                  <span className="flex flex-col items-end">
                    <span
                      className={`font-mono tabular text-body-sm ${
                        row.points < 0 ? "text-danger" : "text-success"
                      }`}
                    >
                      {row.points > 0 ? "+" : ""}
                      {row.points}
                    </span>
                    <span className="text-caption text-muted">
                      {formatDateTime(new Date(row.createdAt))}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
