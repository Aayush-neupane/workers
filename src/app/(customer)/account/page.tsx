import type { Metadata } from "next";
import Link from "next/link";
import { AddressForm } from "@/components/app/address-form";
import { DeleteAddressButton } from "@/components/app/delete-address-button";
import { DevAccess } from "@/components/app/dev-access";
import { ProfileForm } from "@/components/app/profile-form";
import { SignOutButton } from "@/components/app/sign-out-button";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { RewardsPanel } from "@/components/rewards/rewards-panel";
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
import { listFavorites } from "@/features/favorites/favorites";
import { dict } from "@/i18n/server";
import { maskPhone } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Account",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  const t = await dict();
  const actor = await getActor();

  if (!actor) {
    return (
      <div className="flex flex-col">
        <PortalPageHero
          eyebrow={t.portal.customerEyebrow}
          title={t.account.heading}
          body={t.account.signedOut}
        />
        <div className="container-page max-w-[34rem] py-8">
          <Card className="flex flex-col gap-3">
            <p className="text-body text-ink-2">{t.account.signedOut}</p>
            <Link href="/signin" className={buttonClasses("primary", "md") + " self-start"}>
              {t.account.signIn}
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
  const favorites = await listFavorites(actor.userId);

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={t.portal.customerEyebrow}
        title={t.account.heading}
        body={`${t.account.phoneLabel}: ${maskPhone(profile.phone)}`}
        actions={<SignOutButton />}
      />

      <div className="container-page py-8">
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
          <div className="flex min-w-0 flex-col gap-6">
            <Card className="flex flex-col gap-4 p-4 md:p-5">
              <h2 className="font-display text-[20px] font-semibold text-ink">
                {t.account.detailsTitle}
              </h2>
              <ProfileForm name={profile.name} email={profile.email} />
            </Card>

            <section className="flex flex-col gap-3" id="addresses">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="font-display text-[22px] font-semibold text-ink">
                  {t.account.addressesTitle}
                </h2>
                <span className="mono-label text-muted">{addresses.length} saved</span>
              </div>

              {addresses.length === 0 ? (
                <p className="text-body-sm text-ink-2">{t.account.addressesEmpty}</p>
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
                            <Badge tone="success">{t.account.defaultBadge}</Badge>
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
                  {t.address.addTitle}
                </h3>
                <AddressForm />
              </Card>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="font-display text-[22px] font-semibold text-ink">
                {t.favorites.title}
              </h2>
              {favorites.length === 0 ? (
                <p className="text-body-sm text-ink-2">{t.favorites.empty}</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {favorites.map((pro) => (
                    <li key={pro.workerId}>
                      <Card className="flex flex-col gap-2 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-display text-[18px] font-semibold text-ink">
                            {pro.name}
                          </p>
                          {pro.ratingCount > 0 ? (
                            <span className="text-body-sm text-ink-2">
                              ★ {pro.ratingAvg?.toFixed(1)} ({pro.ratingCount})
                            </span>
                          ) : null}
                        </div>
                        {pro.services.length > 0 ? (
                          <div className="flex gap-2">
                            <Link
                              href={`/services/${pro.services[0]?.slug}`}
                              prefetch={false}
                              className="inline-flex min-h-11 items-center justify-center rounded-pill bg-brick-100 px-4 text-body-sm font-semibold text-brand-700"
                            >
                              {t.favorites.bookAgain}
                            </Link>
                          </div>
                        ) : null}
                      </Card>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <DevAccess />
          </div>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-24" id="rewards">
            {rewardsOn ? (
              <>
                <RewardsPanel balance={balance} referral={referral} transactions={transactions} />
                <Link
                  href="/rewards"
                  className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
                >
                  {t.rewards.openFull}
                </Link>
              </>
            ) : null}

            <Card className="flex flex-col gap-2 p-4">
              <h3 className="font-display text-[18px] font-semibold text-ink">{t.portal.support}</h3>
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
