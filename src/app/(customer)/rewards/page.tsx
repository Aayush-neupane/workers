import type { Metadata } from "next";
import Link from "next/link";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { RewardsPanel } from "@/components/rewards/rewards-panel";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getAdminSettings } from "@/features/admin/settings";
import { getActor } from "@/features/auth/session";
import {
  getReferralSummary,
  getRewardBalance,
  listRewardTransactions,
} from "@/features/rewards/rewards";
import { en } from "@/i18n/en";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Rewards",
  robots: { index: false, follow: false },
};

export default async function RewardsPage() {
  const actor = await getActor();
  if (!actor) {
    return (
      <div className="flex flex-col">
        <PortalPageHero eyebrow={en.portal.loyalty} title={en.rewards.title} body={en.rewards.pageIntro} />
        <div className="container-page max-w-[34rem] py-8">
          <Card className="flex flex-col gap-3">
            <p className="text-body text-ink-2">{en.account.signedOut}</p>
            <Link href="/signin?next=/rewards" className={buttonClasses("primary", "md") + " self-start"}>
              {en.account.signIn}
            </Link>
          </Card>
        </div>
      </div>
    );
  }

  const settings = await getAdminSettings();
  if (!settings.featureFlags.rewards) {
    return (
      <div className="flex flex-col">
        <PortalPageHero eyebrow={en.portal.loyalty} title={en.rewards.title} body={en.rewards.pageIntro} />
        <div className="container-page max-w-[42rem] py-8">
          <EmptyState title={en.rewards.title} body={en.rewards.historyEmpty} />
        </div>
      </div>
    );
  }

  const [balance, transactions, referral] = await Promise.all([
    getRewardBalance(actor.userId),
    listRewardTransactions(actor.userId),
    getReferralSummary(actor.userId),
  ]);

  return (
    <div className="flex flex-col">
      <PortalPageHero eyebrow={en.portal.loyalty} title={en.rewards.title} body={en.rewards.pageIntro} />
      <div className="container-page flex max-w-[42rem] flex-col gap-4 py-8">
        <RewardsPanel balance={balance} referral={referral} transactions={transactions} />
      </div>
    </div>
  );
}
