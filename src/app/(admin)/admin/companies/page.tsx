import type { Metadata } from "next";
import Link from "next/link";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { CompanyForm } from "@/components/admin/company-form";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageActor } from "@/features/admin/guard";
import { listCompanies } from "@/features/admin/companies";
import { dict } from "@/i18n/server";

export const metadata: Metadata = { title: "Companies", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminCompaniesPage() {
  const actor = await pageActor("companies.manage");
  const t = await dict();
  if (!actor) return <AdminForbidden title={t.admin.companiesTitle} />;

  const companies = await listCompanies();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={t.admin.companiesTitle} intro={t.admin.companiesIntro} />
      <CompanyForm />

      {companies.length === 0 ? (
        <EmptyState title={t.admin.companiesTitle} body={t.admin.companiesEmpty} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {companies.map((company) => (
            <li key={company.id}>
              <Card className="flex h-full flex-col gap-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-heading text-ink">{company.name}</h2>
                  <Badge tone={company.isActive ? "success" : "accent"}>
                    {company.isActive ? t.admin.active : t.admin.companyPending}
                  </Badge>
                  <Badge tone="info">
                    {company.billingMode === "MONTHLY"
                      ? t.admin.companyBillingMonthly
                      : t.admin.companyBillingCash}
                  </Badge>
                </div>
                <p className="text-body-sm text-ink-2">
                  {company.contactName} · {company.contactPhone}
                </p>
                <p className="text-caption text-muted">
{company.members} {t.admin.companyMembers.toLowerCase()} · {company.bookings}{" "}
                  {t.admin.companyBookings.toLowerCase()}
                </p>
                <Link
                  href={`/admin/companies/${company.id}`}
                  className="inline-flex min-h-11 w-fit items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
                >
                  {t.admin.companyOpen}
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
