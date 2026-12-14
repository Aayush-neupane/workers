import { ReferralForm } from "@/components/rewards/referral-form";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { ReferralSummary } from "@/features/rewards/rewards";
import type { RewardTransaction } from "@/features/rewards/rewards";
import { dict } from "@/i18n/server";
import { formatDateTime } from "@/lib/time";

/** Shared loyalty panel: balance, referral code and points history. */
export async function RewardsPanel({
  balance,
  referral,
  transactions,
}: {
  balance: number;
  referral: ReferralSummary | null;
  transactions: RewardTransaction[];
}) {
  const t = await dict();
  return (
    <>
      <div className="rounded-card bg-brand-900 p-5 text-white">
        <p className="mono-label text-brick-300">{t.portal.loyalty}</p>
        <p className="mt-1 font-display text-display-xl leading-none font-semibold text-white">
          {balance}
          <span className="ml-1 text-heading font-medium text-white/70">{t.rewards.points}</span>
        </p>
        <p className="mt-2 text-body-sm text-white/70">{t.rewards.earnNote}</p>
      </div>

      {referral ? (
        <Card className="flex flex-col gap-3 p-4">
          <h3 className="font-display text-heading font-semibold text-ink">
            {t.rewards.referralTitle}
          </h3>
          <p className="text-body-sm text-ink-2">{t.rewards.referralIntro}</p>
          <ReferralForm code={referral.code} />
          {referral.uses.length > 0 ? (
            <ul className="flex flex-col divide-y divide-line">
              {referral.uses.map((use) => (
                <li
                  key={`${use.refereeName}-${use.createdAt}-${use.rewarded ? "r" : "p"}`}
                  className="flex items-center justify-between gap-3 py-2 text-body-sm"
                >
                  <span className="text-ink-2">{use.refereeName}</span>
                  <Badge tone={use.rewarded ? "success" : "neutral"}>
                    {use.rewarded ? t.rewards.useRewarded : t.rewards.usePending}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      ) : null}

      <Card className="flex flex-col gap-2 p-4">
        <h3 className="font-display text-heading font-semibold text-ink">
          {t.rewards.historyTitle}
        </h3>
        <p className="text-caption text-muted">{t.rewards.earnNote}</p>
        {transactions.length === 0 ? (
          <p className="text-body-sm text-ink-2">{t.rewards.historyEmpty}</p>
        ) : (
          <ul className="flex max-h-72 flex-col divide-y divide-line overflow-y-auto">
            {transactions.map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                <div className="flex flex-col">
                  <span className="text-body-sm text-ink">{entry.reason}</span>
                  <span className="text-caption text-muted">
                    {formatDateTime(new Date(entry.createdAt))}
                  </span>
                </div>
                <span
                  className={`font-mono tabular text-body-sm ${
                    entry.points >= 0 ? "text-success" : "text-danger"
                  }`}
                >
                  {entry.points >= 0 ? "+" : ""}
                  {entry.points}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
