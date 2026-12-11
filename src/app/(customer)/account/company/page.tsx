import type { Metadata } from "next";
import Link from "next/link";
import { CompanyRequestForm } from "@/components/account/company-request-form";
import { PortalPageHero } from "@/components/portal/portal-page-hero";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getActor } from "@/features/auth/session";
import { getCompanyAccountState } from "@/features/companies/request";
import { dict } from "@/i18n/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Company account",
  robots: { index: false, follow: false },
};

export default async function CompanyAccountPage() {
  const t = await dict();
  const actor = await getActor();

  if (!actor) {
    return (
      <div className="flex flex-col">
        <PortalPageHero eyebrow={t.portal.customerEyebrow} title={t.account.companyTitle} body={t.account.companyBody} />
        <div className="container-page max-w-[34rem] py-8">
          <Link href="/signin?next=/account/company" className={buttonClasses("primary", "md")}>
            {t.account.signIn}
          </Link>
        </div>
      </div>
    );
  }

  const state = await getCompanyAccountState(actor.userId);

  return (
    <div className="flex flex-col">
      <PortalPageHero eyebrow={t.portal.customerEyebrow} title={t.account.companyTitle} body={t.account.companyBody} />
      <div className="container-page max-w-[42rem] py-8">
        {state.kind === "member" ? (
          <Card className="flex flex-col gap-2 p-5">
            <h2 className="font-display text-heading text-ink">{state.name}</h2>
            <p className="text-body-sm text-ink-2">
              {state.billingMode === "MONTHLY"
                ? t.account.companyMemberMonthly
                : t.account.companyMemberCash}
            </p>
            <Link href="/services" className={buttonClasses("primary", "sm") + " self-start"}>
              {t.nav.bookService}
            </Link>
          </Card>
        ) : state.kind === "pending" ? (
          <Card className="flex flex-col gap-2 p-5">
            <h2 className="font-display text-heading text-ink">{state.name}</h2>
            <p className="text-body-sm text-ink-2">{t.account.companyPendingBody}</p>
          </Card>
        ) : (
          <CompanyRequestForm />
        )}
      </div>
    </div>
  );
}
