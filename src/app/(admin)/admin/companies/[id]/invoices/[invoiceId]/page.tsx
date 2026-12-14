import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { PrintButton } from "@/components/admin/print-button";
import { Card } from "@/components/ui/card";
import { pageActor } from "@/features/admin/guard";
import { getCompanyInvoice } from "@/features/admin/companies";
import { dict } from "@/i18n/server";
import { brand } from "@/config/brand";
import { formatNpr } from "@/lib/money";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Params = Promise<{ id: string; invoiceId: string }>;

export default async function CompanyInvoicePage({ params }: { params: Params }) {
  const actor = await pageActor("companies.manage");
  const t = await dict();
  if (!actor) return <AdminForbidden title={t.admin.companyInvoices} />;

  const { id, invoiceId } = await params;
  const invoice = await getCompanyInvoice(id, invoiceId);
  if (!invoice) notFound();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href={`/admin/companies/${invoice.company.id}`}
          className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4"
        >
          {t.admin.companyOpen}
        </Link>
        <PrintButton />
      </div>

      <h1 className="sr-only">
        {t.admin.companyInvoice} {invoice.invoiceNo}
      </h1>
      <Card className="mx-auto flex w-full max-w-[46rem] flex-col gap-6 p-6 print:border-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
          <div className="flex flex-col gap-1">
            <p className="font-display text-heading text-ink">{brand.name}</p>
            <p className="text-caption text-muted">{brand.shortDescription}</p>
            <p className="text-caption text-muted">{brand.supportPhone}</p>
          </div>
          <div className="text-right">
            <p className="mono-label text-muted">{t.admin.companyInvoice}</p>
            <p className="font-mono text-body font-semibold text-ink">{invoice.invoiceNo}</p>
            <p className="text-caption text-muted">{invoice.status}</p>
          </div>
        </header>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <p className="mono-label text-muted">{t.admin.companyName}</p>
            <p className="text-body font-medium text-ink">{invoice.company.name}</p>
            <p className="text-body-sm text-ink-2">{invoice.company.addressText}</p>
            <p className="text-body-sm text-ink-2">
              {invoice.company.contactName} · {invoice.company.contactPhone}
            </p>
            {invoice.company.panVat ? (
              <p className="text-body-sm text-ink-2">PAN/VAT: {invoice.company.panVat}</p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1 sm:text-right">
            <p className="mono-label text-muted">{t.admin.companyPeriodStart} → {t.admin.companyPeriodEnd}</p>
            <p className="text-body-sm text-ink">
              {invoice.periodStart.slice(0, 10)} → {invoice.periodEnd.slice(0, 10)}
            </p>
            {invoice.dueAt ? (
              <p className="text-body-sm text-ink-2">
                {t.admin.companyDue}: {formatDateTime(new Date(invoice.dueAt))}
              </p>
            ) : null}
            <p className="text-caption text-muted">
              {t.admin.companyGenerated}: {formatDateTime(new Date(invoice.createdAt))}
            </p>
          </div>
        </div>

        <table className="w-full text-body-sm">
          <thead>
            <tr className="border-b border-line text-left mono-label text-muted">
              <th scope="col" className="py-2">{t.admin.companyInvoice}</th>
              <th scope="col" className="py-2 text-right">{t.admin.detailAmount}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {invoice.lines.map((line) => (
              <tr key={line.id}>
                <td className="py-2 text-ink">{line.description}</td>
                <td className="py-2 text-right font-mono tabular text-ink">
                  {formatNpr(line.amountPaisa)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line">
              <td className="py-3 font-medium text-ink">{t.admin.companyTotal}</td>
              <td className="py-3 text-right font-mono tabular text-price text-ink">
                {formatNpr(invoice.totalPaisa)}
              </td>
            </tr>
          </tfoot>
        </table>

        {invoice.note ? <p className="text-body-sm text-ink-2">{invoice.note}</p> : null}
        <p className="text-caption text-muted">{t.admin.companyInvoiceNote}</p>
      </Card>
    </div>
  );
}
