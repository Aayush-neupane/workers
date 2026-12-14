import type { Metadata } from "next";
import Link from "next/link";
import { AddressForm } from "@/components/app/address-form";
import { AddressDefaultButton } from "@/components/app/address-default-button";
import { DeleteAddressButton } from "@/components/app/delete-address-button";
import { FavoriteButton } from "@/components/favorites/favorite-button";
import { DevAccess } from "@/components/app/dev-access";
import { ProfileForm } from "@/components/app/profile-form";
import { SignOutButton } from "@/components/app/sign-out-button";
import { SeriesManager } from "@/components/booking/series-manager";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { RewardsPanel } from "@/components/rewards/rewards-panel";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getAdminSettings } from "@/features/admin/settings";
import { listAddresses } from "@/features/auth/addresses";
import { getProfile } from "@/features/auth/profile";
import { getActor } from "@/features/auth/session";
import { listSeries } from "@/features/booking/series";
import { listFavorites } from "@/features/favorites/favorites";
import {
  getReferralSummary,
  getRewardBalance,
  listRewardTransactions,
} from "@/features/rewards/rewards";
import { fill } from "@/i18n/en";
import { dict } from "@/i18n/server";
import { brand } from "@/config/brand";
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
            <Link href="/signin?next=/account" className={buttonClasses("primary", "md") + " self-start"}>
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
  const [balance, transactions, referral, favorites, series] = await Promise.all([
    rewardsOn ? getRewardBalance(actor.userId) : Promise.resolve(0),
    rewardsOn ? listRewardTransactions(actor.userId) : Promise.resolve([]),
    rewardsOn ? getReferralSummary(actor.userId) : Promise.resolve(null),
    listFavorites(actor.userId),
    listSeries(actor.userId),
  ]);

  const initial = (profile.name.trim().charAt(0) || t.portal.roleCustomer.charAt(0)).toUpperCase();

  return (
    <div className="flex flex-col">
      <PortalPageHero
        eyebrow={t.portal.customerEyebrow}
        title={t.account.heading}
        body={t.account.body}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="info">{t.portal.roleCustomer}</Badge>
            <span className="font-mono text-caption text-muted">{maskPhone(profile.phone)}</span>
          </div>
        }
        actions={<SignOutButton />}
      />

      <div className="container-page py-8">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex min-w-0 flex-col gap-8">
            <Card className="flex flex-col gap-4 p-4 md:p-5">
              <div>
                <h2 className="font-display text-title font-semibold text-ink">
                  {t.account.detailsTitle}
                </h2>
                <p className="mt-0.5 text-caption text-muted">
                  {t.account.detailsHint}
                </p>
              </div>
              <ProfileForm name={profile.name} email={profile.email} />
            </Card>

            <section className="flex flex-col gap-3" id="addresses">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="font-display text-title font-semibold text-ink">
                  {t.account.addressesTitle}
                </h2>
                <span className="mono-label text-muted">{fill(t.favorites.savedCount, { count: addresses.length })}</span>
              </div>

              {addresses.length === 0 ? (
                <p className="text-body-sm text-ink-2">{t.account.addressesEmpty}</p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {addresses.map((address) => (
                    <li key={address.id} className="flex">
                      <Card className="flex h-full w-full flex-col gap-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brick-100 text-brick-600">
                              <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={1.7}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                                className="size-4"
                              >
                                <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" />
                                <circle cx="12" cy="11" r="2" />
                              </svg>
                            </span>
                            <p className="truncate font-display text-heading font-semibold text-ink">
                              {address.label}
                            </p>
                          </div>
                          {address.isDefault ? (
                            <Badge tone="success">{t.account.defaultBadge}</Badge>
                          ) : null}
                        </div>
                        <div className="flex flex-col gap-0.5 text-body-sm text-ink-2">
                          <p>
                            {t.address.ward} {address.ward}, {address.street}
                          </p>
                          {address.landmark ? <p>{address.landmark}</p> : null}
                        </div>
                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-caption text-muted">
                          <span>
                            {address.contactName} ·{" "}
                            <span className="font-mono">{maskPhone(address.contactPhone)}</span>
                          </span>
                          <span className="flex flex-wrap items-center gap-3">
                            {address.isDefault ? null : <AddressDefaultButton id={address.id} />}
                            <DeleteAddressButton id={address.id} />
                          </span>
                        </div>
                        <details className="w-full border-t border-line pt-2">
                          <summary className="flex min-h-11 cursor-pointer items-center text-body-sm text-ink-2 underline underline-offset-4">
                            {t.address.edit}
                          </summary>
                          <div className="pt-3">
                            <AddressForm address={address} wards={settings.wards} />
                          </div>
                        </details>
                      </Card>
                    </li>
                  ))}
                </ul>
              )}

              <Card flush className="overflow-hidden">
                <details className="group" open={addresses.length === 0}>
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 md:px-5 [&::-webkit-details-marker]:hidden">
                    <span className="font-display text-heading font-semibold text-ink">
                      {t.address.addTitle}
                    </span>
                    <span className="flex size-8 items-center justify-center rounded-full border border-line bg-surface-2 text-heading leading-none text-ink-2 transition-transform duration-[var(--motion-fast)] group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <div className="border-t border-line p-4 md:p-5">
                    <AddressForm wards={settings.wards} />
                  </div>
                </details>
              </Card>
            </section>

            <SeriesManager series={series} />

            <section className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2 className="font-display text-title font-semibold text-ink">
                  {t.favorites.title}
                </h2>
                {favorites.length > 0 ? (
                  <span className="mono-label text-muted">
                    {t.favorites.savedCount.replace("{count}", String(favorites.length))}
                  </span>
                ) : null}
              </div>
              {favorites.length === 0 ? (
                <p className="max-w-[50ch] text-body-sm text-ink-2">{t.favorites.empty}</p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {favorites.map((pro) => (
                    <li key={pro.workerId} className="flex">
                      <Card className="flex h-full w-full flex-col gap-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-display text-heading font-semibold text-ink">
                            {pro.name}
                          </p>
                          {pro.ratingCount > 0 ? (
                            <span role="img" aria-label={`${pro.ratingAvg?.toFixed(1)} / 5`} className="text-body-sm text-ink-2">
                              ★ {pro.ratingAvg?.toFixed(1)} ({pro.ratingCount})
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-auto flex flex-wrap items-center gap-2">
                          {pro.available && pro.services.length > 0 ? (
                            <Link
                              href={`/book/${pro.services[0]?.slug}?pro=${pro.workerId}`}
                              prefetch={false}
                              className="inline-flex min-h-11 items-center justify-center rounded-pill bg-brick-100 px-4 text-body-sm font-semibold text-brand-700"
                            >
                              {t.favorites.bookAgain}
                            </Link>
                          ) : pro.available ? null : (
                            <span className="text-caption text-muted">{t.favorites.unavailable}</span>
                          )}
                          <FavoriteButton workerId={pro.workerId} initialSaved />
                        </div>
                      </Card>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <DevAccess />
          </div>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-24" id="rewards">
            <Card className="flex flex-col gap-4 p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-900 font-display text-title font-semibold text-brick-300">
                  {initial}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display text-title font-semibold text-ink">
                    {profile.name || t.account.nameEmpty}
                  </p>
                  <p className="font-mono text-caption text-muted">{maskPhone(profile.phone)}</p>
                </div>
              </div>
              <div className="flex flex-col border-t border-line pt-1">
                <AccountLink href="/bookings" label={t.bookings.heading} />
                <AccountLink href="/receipts" label={t.receipts.title} />
                {rewardsOn ? <AccountLink href="/rewards" label={t.rewards.title} /> : null}
                <AccountLink href="/support" label={t.support.title} />
                <AccountLink href="/account/company" label={t.account.companyTitle} />
              </div>
            </Card>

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

            <Card className="flex flex-col gap-2 p-5">
              <p className="mono-label text-muted">{t.footer.phoneLabel}</p>
              <a
                href={`tel:+977${brand.supportPhone}`}
                className="inline-flex min-h-11 items-center font-display text-title font-semibold text-ink"
              >
                {brand.supportPhone}
              </a>
              <p className="text-caption text-muted">{t.footer.hours}</p>
              <p className="text-caption text-muted">{t.footer.area}</p>
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}

function AccountLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="group flex min-h-11 items-center justify-between gap-3 border-b border-line/70 py-1 text-body-sm font-medium text-ink last:border-b-0"
    >
      {label}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="size-4 text-muted transition-transform duration-[var(--motion-fast)] group-hover:translate-x-0.5"
      >
        <path d="M4 12h15m0 0-5-5m5 5-5 5" />
      </svg>
    </Link>
  );
}
