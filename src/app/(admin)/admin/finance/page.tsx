import type { Metadata } from "next";
import Link from "next/link";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { SettlementCard } from "@/components/admin/settlement-card";
import { Table, Td, Th } from "@/components/admin/table";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  getCashReconciliation,
  getWeeklyPayouts,
  listLedger,
  listOpenBalances,
  listSettlements,
} from "@/features/admin/finance";
import { pageActor } from "@/features/admin/guard";
import { can } from "@/features/admin/permissions";
import { en } from "@/i18n/en";
import { formatNpr } from "@/lib/money";
import { formatDateTime, formatDay } from "@/lib/time";

export const metadata: Metadata = { title: "Finance", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminFinancePage() {
  const actor = await pageActor("finance.view");
  if (!actor) return <AdminForbidden title={en.admin.financeTitle} />;

  const [balances, ledger, settlements, reconciliation, payouts] = await Promise.all([
    listOpenBalances(),
    listLedger(50),
    listSettlements(20),
    getCashReconciliation(14),
    getWeeklyPayouts(7),
  ]);
  const canSettle = can(actor.roles, "finance.settle");

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={en.admin.financeTitle}
        intro={en.admin.financeIntro}
        action={{ href: "/api/v1/admin/finance/export", label: en.admin.exportCsv }}
      />

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-title text-ink">{en.admin.openBalanceTitle}</h2>
        {balances.length === 0 ? (
          <EmptyState title={en.admin.openBalanceTitle} body={en.admin.openBalanceEmpty} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {balances.map((balance) =>
              canSettle ? (
                <SettlementCard
                  key={balance.workerId}
                  workerId={balance.workerId}
                  name={balance.name}
                  openPaisa={balance.openPaisa}
                  rows={balance.rows}
                />
              ) : (
                <Card key={balance.workerId} className="flex flex-col gap-2">
                  <h3 className="font-display text-heading text-ink">{balance.name}</h3>
                  <p className="font-mono tabular text-price text-ink">{formatNpr(balance.openPaisa)}</p>
                  <p className="text-caption text-muted">
                    {balance.rows} {en.admin.tableRows.toLowerCase()}
                    {balance.oldestAt ? ` · ${formatDateTime(new Date(balance.oldestAt))}` : ""}
                  </p>
                </Card>
              ),
            )}
          </div>
        )}
        {canSettle && balances.length > 0 ? (
          <p className="max-w-[70ch] text-caption text-muted">{en.admin.settleIntro}</p>
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-title text-ink">{en.admin.ledgerTitle}</h2>
        {ledger.length === 0 ? (
          <EmptyState title={en.admin.ledgerTitle} body={en.admin.ledgerEmpty} />
        ) : (
          <>
            <Table label={en.admin.ledgerTitle}>
              <thead>
                <tr>
                  <Th>{en.admin.tableBooking}</Th>
                  <Th>{en.admin.tablePro}</Th>
                  <Th right>{en.admin.detailAmount}</Th>
                  <Th right>{en.admin.detailCommission}</Th>
                  <Th>{en.admin.tableStatus}</Th>
                  <Th>{en.admin.auditWhen}</Th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((entry) => (
                  <tr key={entry.id}>
                    <Td mono>
                      <Link
                        href={`/admin/bookings/${entry.bookingId}` as never}
                        className="inline-flex min-h-11 items-center underline underline-offset-4"
                      >
                        {entry.bookingNo}
                      </Link>
                    </Td>
                    <Td>{entry.workerName}</Td>
                    <Td mono right>
                      {formatNpr(entry.grossPaisa)}
                    </Td>
                    <Td mono right>
                      {formatNpr(entry.commissionPaisa + entry.adjustmentPaisa)}
                    </Td>
                    <Td>
                      <Badge tone={entry.isSettled ? "success" : "accent"}>
                        {entry.isSettled ? en.admin.ledgerSettled : en.admin.ledgerOpen}
                      </Badge>
                    </Td>
                    <Td>{formatDateTime(new Date(entry.createdAt))}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>

            <ul className="flex flex-col gap-2 md:hidden">
              {ledger.map((entry) => (
                <li key={entry.id} className="rounded-card border border-line bg-surface p-3">
                  <Link
                    href={`/admin/bookings/${entry.bookingId}` as never}
                    className="mono-label inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    {entry.bookingNo}
                  </Link>
                  <p className="text-body-sm text-ink">{entry.workerName}</p>
                  <p className="flex items-center justify-between gap-2 text-caption text-muted">
                    <span>
                      {formatNpr(entry.commissionPaisa + entry.adjustmentPaisa)} of{" "}
                      {formatNpr(entry.grossPaisa)}
                    </span>
                    <Badge tone={entry.isSettled ? "success" : "accent"}>
                      {entry.isSettled ? en.admin.ledgerSettled : en.admin.ledgerOpen}
                    </Badge>
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-title text-ink">{en.admin.cashTitle}</h2>
        <p className="max-w-[70ch] text-body-sm text-ink-2">{en.admin.cashIntro}</p>
        {reconciliation.length === 0 ? (
          <EmptyState title={en.admin.cashTitle} body={en.admin.cashEmpty} />
        ) : (
          <>
            <Table label={en.admin.cashTitle}>
              <thead>
                <tr>
                  <Th>{en.admin.cashDate}</Th>
                  <Th right>{en.admin.cashJobs}</Th>
                  <Th right>{en.admin.detailAmount}</Th>
                  <Th right>{en.admin.detailCommission}</Th>
                  <Th right>{en.admin.cashNet}</Th>
                </tr>
              </thead>
              <tbody>
                {reconciliation.map((day) => (
                  <tr key={day.date}>
                    <Td>{formatDay(day.date, "long")}</Td>
                    <Td mono right>
                      {day.jobs}
                    </Td>
                    <Td mono right>
                      {formatNpr(day.grossPaisa)}
                    </Td>
                    <Td mono right>
                      {formatNpr(day.commissionPaisa)}
                    </Td>
                    <Td mono right>
                      {formatNpr(day.netPaisa)}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>

            <ul className="flex flex-col gap-2 md:hidden">
              {reconciliation.map((day) => (
                <li key={day.date} className="rounded-card border border-line bg-surface p-3">
                  <p className="text-body-sm text-ink">{formatDay(day.date, "long")}</p>
                  <p className="text-caption text-muted">
                    {day.jobs} jobs · {formatNpr(day.grossPaisa)} · fee {formatNpr(day.commissionPaisa)}
                  </p>
                  <p className="text-caption text-muted">
                    {en.admin.cashNet}: {formatNpr(day.netPaisa)}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-title text-ink">{en.admin.payoutsTitle}</h2>
        <p className="max-w-[70ch] text-body-sm text-ink-2">{en.admin.payoutsIntro}</p>
        {payouts.length === 0 ? (
          <EmptyState title={en.admin.payoutsTitle} body={en.admin.payoutsEmpty} />
        ) : (
          <>
            <Table label={en.admin.payoutsTitle}>
              <thead>
                <tr>
                  <Th>{en.admin.payoutsPro}</Th>
                  <Th right>{en.admin.payoutsJobs}</Th>
                  <Th right>{en.admin.payoutsGross}</Th>
                  <Th right>{en.admin.payoutsCommission}</Th>
                  <Th right>{en.admin.payoutsNet}</Th>
                  <Th right>{en.admin.payoutsOnline}</Th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((payout) => (
                  <tr key={payout.workerId}>
                    <Td>{payout.name}</Td>
                    <Td mono right>
                      {payout.jobs}
                    </Td>
                    <Td mono right>
                      {formatNpr(payout.grossPaisa)}
                    </Td>
                    <Td mono right>
                      {formatNpr(payout.commissionPaisa)}
                    </Td>
                    <Td mono right>
                      {formatNpr(payout.netPaisa)}
                    </Td>
                    <Td mono right>
                      {payout.onlineJobs}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>

            <ul className="flex flex-col gap-2 md:hidden">
              {payouts.map((payout) => (
                <li key={payout.workerId} className="rounded-card border border-line bg-surface p-3">
                  <p className="flex items-center justify-between gap-2 text-body-sm text-ink">
                    <span>{payout.name}</span>
                    <span className="font-mono tabular">{formatNpr(payout.netPaisa)}</span>
                  </p>
                  <p className="text-caption text-muted">
                    {payout.jobs} jobs · {formatNpr(payout.grossPaisa)} · fee{" "}
                    {formatNpr(payout.commissionPaisa)}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-title text-ink">{en.admin.settlementsTitle}</h2>
        {settlements.length === 0 ? (
          <EmptyState title={en.admin.settlementsTitle} body={en.admin.settlementsEmpty} />
        ) : (
          <>
            <Table label={en.admin.settlementsTitle}>
              <thead>
                <tr>
                  <Th>{en.admin.settlementPro}</Th>
                  <Th right>{en.admin.settlementAmount}</Th>
                  <Th right>{en.admin.settlementRows}</Th>
                  <Th>{en.admin.settlementNote}</Th>
                  <Th>{en.admin.auditWhen}</Th>
                </tr>
              </thead>
              <tbody>
                {settlements.map((settlement) => (
                  <tr key={settlement.id}>
                    <Td>{settlement.workerName}</Td>
                    <Td mono right>
                      {formatNpr(settlement.amountPaisa)}
                    </Td>
                    <Td mono right>
                      {settlement.rows}
                    </Td>
                    <Td>{settlement.note}</Td>
                    <Td>{formatDateTime(new Date(settlement.createdAt))}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>

            <ul className="flex flex-col gap-2 md:hidden">
              {settlements.map((settlement) => (
                <li key={settlement.id} className="rounded-card border border-line bg-surface p-3">
                  <p className="flex items-center justify-between gap-2 text-body-sm text-ink">
                    <span>{settlement.workerName}</span>
                    <span className="font-mono tabular">{formatNpr(settlement.amountPaisa)}</span>
                  </p>
                  <p className="text-caption text-muted">
                    {settlement.rows} rows · {settlement.note}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
