import type { Metadata } from "next";
import Link from "next/link";
import { AddressForm } from "@/components/app/address-form";
import { DeleteAddressButton } from "@/components/app/delete-address-button";
import { ProfileForm } from "@/components/app/profile-form";
import { SignOutButton } from "@/components/app/sign-out-button";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { listAddresses } from "@/features/auth/addresses";
import { getProfile } from "@/features/auth/profile";
import { getActor } from "@/features/auth/session";
import { maskPhone } from "@/lib/format";
import { en } from "@/i18n/en";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Account",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  const actor = await getActor();

  if (!actor) {
    return (
      <div className="container-page flex max-w-[34rem] flex-col gap-4 py-8">
        <h1 className="font-display text-display-lg text-ink">{en.account.heading}</h1>
        <p className="text-body text-ink-2">{en.account.signedOut}</p>
        <Link href="/signin" className={buttonClasses("primary", "md") + " self-start"}>
          {en.account.signIn}
        </Link>
      </div>
    );
  }

  const [profile, addresses] = await Promise.all([
    getProfile(actor.userId),
    listAddresses(actor.userId),
  ]);

  return (
    <div className="container-page flex max-w-[42rem] flex-col gap-8 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-display-lg text-ink">{en.account.heading}</h1>
          <p className="text-body-sm text-muted">
            {en.account.phoneLabel}: <span className="font-mono">{maskPhone(profile.phone)}</span>
          </p>
        </div>
        <SignOutButton />
      </div>

      <Card className="flex flex-col gap-4">
        <h2 className="font-display text-heading text-ink">{en.account.detailsTitle}</h2>
        <ProfileForm name={profile.name} email={profile.email} />
      </Card>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-heading text-ink">{en.account.addressesTitle}</h2>

        {addresses.length === 0 ? (
          <p className="text-body-sm text-ink-2">{en.account.addressesEmpty}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {addresses.map((address) => (
              <li key={address.id}>
                <Card className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-display text-heading text-ink">{address.label}</p>
                    {address.isDefault ? <Badge tone="success">{en.account.defaultBadge}</Badge> : null}
                  </div>
                  <p className="text-body-sm text-ink-2">
                    Ward {address.ward}, {address.street}
                    {address.landmark ? ` — ${address.landmark}` : ""}
                  </p>
                  <p className="text-caption text-muted">
                    {address.contactName} · <span className="font-mono">{maskPhone(address.contactPhone)}</span>
                  </p>
                  <div className="pt-1">
                    <DeleteAddressButton id={address.id} />
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}

        <Card className="flex flex-col gap-4">
          <h3 className="font-display text-heading text-ink">{en.address.addTitle}</h3>
          <AddressForm />
        </Card>
      </section>
    </div>
  );
}
