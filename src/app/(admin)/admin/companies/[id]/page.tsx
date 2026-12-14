import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { CompanyForm } from "@/components/admin/company-form";
import { CompanyInvoices } from "@/components/admin/company-invoices";
import { CompanyMembers } from "@/components/admin/company-members";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageActor } from "@/features/admin/guard";
import { getCompany } from "@/features/admin/companies";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";

export const metadata: Metadata = { title: "Company", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

export default async function AdminCompanyPage({ params }: { params: Params }) {
  const actor = await pageActor("companies.manage");
  const t = await dict();
  if (!actor) return <AdminForbidden title={t.admin.companiesTitle} />;

  const { id } = await params;
  const company = await getCompany(id);
  if (!company) notFound();

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={company.name}
        intro={`${company.contactName} · ${company.contactPhone}`}
      />

      <div className="flex flex-wrap gap-2">
        <Badge tone={company.isActive ? "success" : "neutral"}>
          {company.isActive ? t.admin.active : t.admin.inactive}
        </Badge>
        <Badge tone="info">
          {company.billingMode === "MONTHLY"
            ? t.admin.companyBillingMonthly
            : t.admin.companyBillingCash}
        </Badge>
        {company.panVat ? <Badge>PAN {company.panVat}</Badge> : null}
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        <Card className="flex flex-col gap-1 p-4">
          <dt className="text-caption text-muted">{t.admin.companyCompletedTotal}</dt>
          <dd className="font-mono tabular text-price text-ink">
            {formatNpr(company.totals.completedPaisa)}
          </dd>
        </Card>
        <Card className="flex flex-col gap-1 p-4">
          <dt className="text-caption text-muted">{t.admin.companyInvoicedTotal}</dt>
          <dd className="font-mono tabular text-price text-ink">
            {formatNpr(company.totals.invoicedPaisa)}
          </dd>
        </Card>
      </dl>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <CompanyForm
          company={{
            id: company.id,
            name: company.name,
            panVat: company.panVat ?? "",
            contactName: company.contactName,
            contactPhone: company.contactPhone,
            contactEmail: company.contactEmail ?? "",
            addressText: company.addressText,
            billingMode: company.billingMode,
            paymentTermDays: company.paymentTermDays,
            isActive: company.isActive,
          }}
        />
        <CompanyMembers companyId={company.id} members={company.members} />
      </div>

      <CompanyInvoices
        companyId={company.id}
        billingMode={company.billingMode}
        invoices={company.invoices}
      />

      <Card className="flex flex-col gap-3 p-4">
        <h2 className="font-display text-heading text-ink">{t.admin.companyBookings}</h2>
        {company.bookings.length === 0 ? (
          <EmptyState title={t.admin.companyBookings} body={t.admin.companyNoBookings} />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[40rem] text-body-sm">
              <thead>
                <tr className="text-left mono-label text-muted">
                  <th scope="col" className="py-2 pr-3">{t.admin.tableBooking}</th>
                  <th scope="col" className="py-2 pr-3">{t.admin.tableService}</th>
                  <th scope="col" className="py-2 pr-3">{t.admin.tableCustomer}</th>
                  <th scope="col" className="py-2 pr-3">{t.admin.tableStatus}</th>
                  <th scope="col" className="py-2 pr-3">{t.admin.companyInvoice}</th>
                  <th scope="col" className="py-2 text-right">{t.admin.detailAmount}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {company.bookings.map((booking) => (
                  <tr key={booking.id}>
                    <td className="py-2 pr-3 font-mono text-ink-2">
                      <Link
                        href={`/admin/bookings/${booking.id}`}
                        className="inline-flex min-h-11 items-center underline underline-offset-4"
                      >
                        {booking.bookingNo}
                      </Link>
                    </td>
                    <td className="py-2 pr-3 text-ink">{booking.serviceName}</td>
                    <td className="py-2 pr-3 text-ink-2">{booking.customerName || "—"}</td>
                    <td className="py-2 pr-3 text-ink-2">
                      {t.admin.status[booking.status as keyof typeof t.admin.status] ??
                        booking.status}
                    </td>
                    <td className="py-2 pr-3 font-mono text-ink-2">{booking.invoiceNo ?? "—"}</td>
                    <td className="py-2 text-right font-mono tabular text-ink">
                      {formatNpr(booking.amountPaisa)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>

            <ul className="flex flex-col gap-3 md:hidden">
              {company.bookings.map((booking) => (
                <li key={booking.id} className="rounded-card border border-line bg-surface p-4">
                  <Link
                    href={`/admin/bookings/${booking.id}`}
                    className="inline-flex min-h-11 items-center font-mono text-body-sm text-ink underline underline-offset-4"
                  >
                    {booking.bookingNo}
                  </Link>
                  <p className="font-display text-heading text-ink">{booking.serviceName}</p>
                  <p className="text-body-sm text-ink-2">
                    {booking.customerName || "—"} ·{" "}
                    {t.admin.status[booking.status as keyof typeof t.admin.status] ??
                      booking.status}
                  </p>
                  <p className="flex items-center justify-between gap-2 text-caption text-muted">
                    <span>{booking.invoiceNo ?? "—"}</span>
                    <span className="font-mono tabular">{formatNpr(booking.amountPaisa)}</span>
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
