import type { Metadata } from "next";
import Link from "next/link";
import type { SupportStatus } from "@prisma/client";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Table, Td, Th } from "@/components/admin/table";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { pageActor } from "@/features/admin/guard";
import { listSupportTickets } from "@/features/admin/support";
import { en } from "@/i18n/en";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Support", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

const ALL: { value: string; label: string; status?: SupportStatus } = {
  value: "all",
  label: en.admin.filterAll,
};

const FILTERS: { value: string; label: string; status?: SupportStatus }[] = [
  ALL,
  { value: "open", label: en.admin.filterOpen, status: "OPEN" },
  { value: "resolved", label: en.admin.filterResolved, status: "RESOLVED" },
];

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await pageActor("support.view");
  if (!actor) return <AdminForbidden title={en.admin.supportTitle} />;

  const params = await searchParams;
  const filter = typeof params.status === "string" ? params.status : "all";
  const active = FILTERS.find((entry) => entry.value === filter) ?? ALL;
  const tickets = await listSupportTickets(active.status);

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader title={en.admin.supportTitle} intro={en.admin.supportIntro} />

      <nav aria-label={en.admin.supportTitle} className="flex flex-wrap gap-2">
        {FILTERS.map((entry) => (
          <Link
            key={entry.value}
            href={`/admin/support?status=${entry.value}` as never}
            aria-current={entry.value === active.value ? "page" : undefined}
            className={`flex min-h-11 items-center rounded-control border px-4 text-body-sm ${
              entry.value === active.value
                ? "border-brand-700 bg-brand-700 text-white"
                : "border-control-line text-ink-2"
            }`}
          >
            {entry.label}
          </Link>
        ))}
      </nav>

      {tickets.length === 0 ? (
        <EmptyState title={en.admin.supportTitle} body={en.admin.supportEmpty} />
      ) : (
        <>
          <Table label={en.admin.supportTitle}>
            <thead>
              <tr>
                <Th>{en.admin.ticketSubject}</Th>
                <Th>{en.admin.ticketCustomer}</Th>
                <Th>{en.admin.ticketBooking}</Th>
                <Th>{en.admin.ticketMessages}</Th>
                <Th>{en.admin.ticketStatus}</Th>
                <Th>{en.admin.ticketUpdated}</Th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((ticket) => (
                <tr key={ticket.id}>
                  <Td>
                    <Link
                      href={`/admin/support/${ticket.id}` as never}
                      className="inline-flex min-h-11 items-center underline underline-offset-4"
                    >
                      {ticket.subject}
                    </Link>
                  </Td>
                  <Td>
                    {ticket.customerName || "—"}
                    <span className="block text-caption text-muted">{ticket.customerPhone}</span>
                  </Td>
                  <Td mono>{ticket.bookingNo ?? "—"}</Td>
                  <Td mono>{ticket.messages}</Td>
                  <Td>
                    <Badge tone={ticket.status === "RESOLVED" ? "success" : "accent"}>
                      {ticket.status === "RESOLVED" ? en.admin.ticketResolved : en.admin.filterOpen}
                    </Badge>
                  </Td>
                  <Td>{formatDateTime(new Date(ticket.updatedAt))}</Td>
                </tr>
              ))}
            </tbody>
          </Table>

          <ul className="flex flex-col gap-3 md:hidden">
            {tickets.map((ticket) => (
              <li key={ticket.id}>
                <Link
                  href={`/admin/support/${ticket.id}` as never}
                  className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-display text-heading text-ink">{ticket.subject}</span>
                    <Badge tone={ticket.status === "RESOLVED" ? "success" : "accent"}>
                      {ticket.status === "RESOLVED" ? en.admin.ticketResolved : en.admin.filterOpen}
                    </Badge>
                  </span>
                  <span className="text-body-sm text-ink-2">
                    {ticket.customerName || ticket.customerPhone}
                    {ticket.bookingNo ? ` · ${ticket.bookingNo}` : ""}
                  </span>
                  <span className="text-caption text-muted">
                    {ticket.messages} messages · {formatDateTime(new Date(ticket.updatedAt))}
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
