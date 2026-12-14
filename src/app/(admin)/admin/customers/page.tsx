import type { Metadata } from "next";
import Link from "next/link";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Table, Td, Th } from "@/components/admin/table";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { pageActor } from "@/features/admin/guard";
import { listAdminCustomers } from "@/features/admin/customers";
import { dict } from "@/i18n/server";

export const metadata: Metadata = { title: "Customers", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Search = Promise<{ q?: string | string[] }>;

export default async function AdminCustomersPage({ searchParams }: { searchParams: Search }) {
  const t = await dict();
  const actor = await pageActor("customers.view");
  if (!actor) return <AdminForbidden title={t.admin.customersTitle} />;

  const { q: qParam } = await searchParams;
  const q = (Array.isArray(qParam) ? (qParam[0] ?? "") : (qParam ?? "")).slice(0, 100);
  const customers = await listAdminCustomers(q);

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={t.admin.customersTitle} intro={t.admin.customersIntro} />

      <form role="search" method="get" className="flex gap-2">
        <label htmlFor="customer-search" className="sr-only">
          {t.admin.customersSearch}
        </label>
        <input
          id="customer-search"
          type="search"
          name="q"
          defaultValue={q}
          placeholder={t.admin.customersSearch}
          className="min-h-11 min-w-0 flex-1 rounded-control border border-control-line bg-surface px-3 text-body text-ink placeholder:text-muted"
        />
        <button
          type="submit"
          className="inline-flex min-h-11 items-center justify-center rounded-pill bg-brand-700 px-5 text-body-sm font-semibold text-brick-300"
        >
          {t.admin.searchLabel}
        </button>
      </form>

      {customers.length === 0 ? (
        <EmptyState title={t.admin.customersTitle} body={t.admin.customersEmpty} />
      ) : (
        <>
          <p className="text-caption text-muted">
            {t.admin.showingLatest.replace("{count}", String(customers.length))}
          </p>
          <Table label={t.admin.customersTitle}>
            <thead>
              <tr>
                <Th>{t.admin.tableCustomer}</Th>
                <Th>{t.admin.tablePhone}</Th>
                <Th right>{t.admin.tableBookings}</Th>
                <Th right>{t.admin.tablePoints}</Th>
                <Th right>{t.admin.tableOpenTickets}</Th>
              </tr>
            </thead>
            <tbody>
              {customers.map((customer) => (
                <tr key={customer.id}>
                  <Td>
                    <Link
                      href={`/admin/customers/${customer.id}` as never}
                      className="inline-flex min-h-11 items-center underline underline-offset-4"
                    >
                      {customer.name || customer.phone}
                    </Link>
                  </Td>
                  <Td mono>{customer.phone}</Td>
                  <Td right>
                    {customer.completed}/{customer.bookings}
                  </Td>
                  <Td right>{customer.points}</Td>
                  <Td right>
                    {customer.openTickets > 0 ? (
                      <Badge tone="accent">{customer.openTickets}</Badge>
                    ) : (
                      "0"
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>

          <ul className="flex flex-col gap-3 md:hidden">
            {customers.map((customer) => (
              <li key={customer.id}>
                <Link
                  href={`/admin/customers/${customer.id}` as never}
                  className="flex flex-col gap-1 rounded-card border border-line bg-surface p-4"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-display text-heading text-ink">
                      {customer.name || customer.phone}
                    </span>
                    {customer.openTickets > 0 ? (
                      <Badge tone="accent">
                        {customer.openTickets} {t.admin.filterOpen.toLowerCase()}
                      </Badge>
                    ) : null}
                  </span>
                  <span className="font-mono text-body-sm text-ink-2">{customer.phone}</span>
                  <span className="text-caption text-muted">
{customer.completed}/{customer.bookings} {t.bookings.completedLabel} ·{" "}
                    {t.bookings.pointsShort.replace("{count}", String(customer.points))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
