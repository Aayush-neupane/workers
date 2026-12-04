import type { Metadata } from "next";
import Link from "next/link";
import { AddressForm } from "@/components/app/address-form";
import { DeleteAddressButton } from "@/components/app/delete-address-button";
import { DevAccess } from "@/components/app/dev-access";
import { ProfileForm } from "@/components/app/profile-form";
import { SignOutButton } from "@/components/app/sign-out-button";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { ReferralForm } from "@/components/rewards/referral-form";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getAdminSettings } from "@/features/admin/settings";
import { listAddresses } from "@/features/auth/addresses";
import { getProfile } from "@/features/auth/profile";
import { getActor } from "@/features/auth/session";
import {
  getReferralSummary,
  getRewardBalance,
  listRewardTransactions,
} from "@/features/rewards/rewards";
import { en } from "@/i18n/en";
import { maskPhone } from "@/lib/format";
import { formatDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Account",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  const actor = await getActor();

  if (!actor) {
    return (
      <div className="flex flex-col">
        <PortalPageHero
          eyebrow={en.portal.customerEyebrow}
          title={en.account.heading}
          body={en.account.signedOut}
        />
        <div className="container-page max-w-[34rem] py-8">
          <Card className="flex flex-col gap-3">
            <p className="text-body text-ink-2">{en.account.signedOut}</p>
            <Link href="/signin" className={buttonClasses("primary", "md") + " self-start"}>
              {en.account.signIn}
            </Link>
          </Card>
        </div>
      </div>
    );
  }

  const [profile, addresses] = await Promise.all([
    getProfile(actor.userId),
    listAddresses(actor.userId),
  ]);

  const settings = await getAdminSettings();
  const rewardsOn = settings.featureFlags.rewards;
  const balance = rewardsOn ? await getRewardBalance(actor.userId) : 0;
  const transactions = rewardsOn ? await listRewardTransactions(actor.userId) : [];
  const referral = rewardsOn ? await getReferralSummary(actor.userId) : null;

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={en.portal.customerEyebrow}
        title={en.account.heading}
        body={`${en.account.phoneLabel}: ${maskPhone(profile.phone)}`}
        actions={<SignOutButton />}
      />

      <div className="container-page py-8">
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
          <div className="flex min-w-0 flex-col gap-6">
            <Card className="flex flex-col gap-4 p-4 md:p-5">
              <h2 className="font-display text-[20px] font-semibold text-ink">
                {en.account.detailsTitle}
              </h2>
              <ProfileForm name={profile.name} email={profile.email} />
            </Card>

            <section className="flex flex-col gap-3" id="addresses">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="font-display text-[22px] font-semibold text-ink">
                  {en.account.addressesTitle}
                </h2>
                <span className="mono-label text-muted">{addresses.length} saved</span>
              </div>

              {addresses.length === 0 ? (
                <p className="text-body-sm text-ink-2">{en.account.addressesEmpty}</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {addresses.map((address) => (
                    <li key={address.id}>
                      <Card className="flex flex-col gap-2 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-display text-[18px] font-semibold text-ink">
                            {address.label}
                          </p>
                          {address.isDefault ? (
                            <Badge tone="success">{en.account.defaultBadge}</Badge>
                          ) : null}
                        </div>
                        <p className="text-body-sm text-ink-2">
                          Ward {address.ward}, {address.street}
                          {address.landmark ? ` — ${address.landmark}` : ""}
                        </p>
                        <p className="text-caption text-muted">
                          {address.contactName} ·{" "}
                          <span className="font-mono">{maskPhone(address.contactPhone)}</span>
                        </p>
                        <div className="pt-1">
                          <DeleteAddressButton id={address.id} />
                        </div>
                      </Card>
                    </li>
                  ))}
                </ul>
              )}

              <Card className="flex flex-col gap-4 p-4 md:p-5">
                <h3 className="font-display text-[18px] font-semibold text-ink">
                  {en.address.addTitle}
                </h3>
                <AddressForm />
              </Card>
            </section>

            <DevAccess />
          </div>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-24" id="rewards">
            {rewardsOn ? (
              <>
                <div className="rounded-card bg-brand-900 p-5 text-white">
                  <p className="mono-label text-brick-300">{en.portal.loyalty}</p>
                  <p className="mt-1 font-display text-[42px] leading-none font-semibold text-white">
                    {balance}
                    <span className="ml-1 text-[18px] font-medium text-white/70">
                      {en.rewards.points}
                    </span>
                  </p>
                  <p className="mt-2 text-body-sm text-white/70">{en.rewards.earnNote}</p>
                </div>

                {referral ? (
                  <Card className="flex flex-col gap-3 p-4">
                    <h3 className="font-display text-[18px] font-semibold text-ink">
                      {en.rewards.referralTitle}
                    </h3>
                    <p className="text-body-sm text-ink-2">{en.rewards.referralIntro}</p>
                    <ReferralForm code={referral.code} />
                    {referral.uses.length > 0 ? (
                      <ul className="flex flex-col divide-y divide-line">
                        {referral.uses.map((use) => (
                          <li
                            key={use.createdAt}
                            className="flex items-center justify-between gap-3 py-2 text-body-sm"
                          >
                            <span className="text-ink-2">{use.refereeName}</span>
                            <Badge tone={use.rewarded ? "success" : "neutral"}>
                              {use.rewarded ? en.rewards.useRewarded : en.rewards.usePending}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </Card>
                ) : null}

                <Card className="flex flex-col gap-2 p-4">
                  <h3 className="font-display text-[18px] font-semibold text-ink">
                    {en.rewards.historyTitle}
                  </h3>
                  <p className="text-caption text-muted">{en.rewards.earnNote}</p>
                  {transactions.length === 0 ? (
                    <p className="text-body-sm text-ink-2">{en.rewards.historyEmpty}</p>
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
            ) : null}

            <Card className="flex flex-col gap-2 p-4">
              <h3 className="font-display text-[18px] font-semibold text-ink">{en.portal.support}</h3>
              <p className="text-body-sm text-ink-2">
                Office help with a booking, address or payment.
              </p>
              <Link
                href="/support"
                className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
              >
                Open support
              </Link>
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}
