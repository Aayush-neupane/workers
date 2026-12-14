import type { Metadata } from "next";
import Link from "next/link";
import { AdminForbidden } from "@/components/admin/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/page-header";
import { SettlementCard } from "@/components/admin/settlement-card";
import { AdjustmentCard } from "@/components/admin/adjustment-card";
import { PayoutCard } from "@/components/admin/payout-card";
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
  listMonthlyPayouts,
} from "@/features/admin/finance";
import { pageActor } from "@/features/admin/guard";
import { can } from "@/features/admin/permissions";
import { effectiveCommissionPaisa } from "@/features/admin/settlement";
import { dict } from "@/i18n/server";
import { formatNpr } from "@/lib/money";
import { formatDateTime, formatDay } from "@/lib/time";

export const metadata: Metadata = { title: "Finance", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminFinancePage() {
  const t = await dict();
  const actor = await pageActor("finance.view");
  if (!actor) return <AdminForbidden title={t.admin.financeTitle} />;

  const [balances, ledger, settlements, reconciliation, payouts, monthlyPayouts] = await Promise.all([
    listOpenBalances(),
    listLedger(50),
    listSettlements(20),
    getCashReconciliation(14),
    getWeeklyPayouts(7),
    listMonthlyPayouts(),
  ]);
  const canSettle = can(actor.roles, "finance.settle");

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title={t.admin.financeTitle}
        intro={t.admin.financeIntro}
        action={{ href: "/api/v1/admin/finance/export", label: t.admin.exportCsv }}
      />

      {canSettle ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-title text-ink">{t.admin.payoutTitle}</h2>
          {monthlyPayouts.length === 0 ? (
            <EmptyState title={t.admin.payoutTitle} body={t.admin.payoutEmpty} />
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {monthlyPayouts.map((payout) => (
                <PayoutCard
                  key={payout.workerId}
                  workerId={payout.workerId}
                  name={payout.name}
                  netPaisa={payout.netPaisa}
                  rows={payout.rows}
                  lines={payout.lines}
                />
              ))}
            </div>
          )}
          <p className="max-w-[70ch] text-caption text-muted">{t.admin.payoutIntro}</p>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-title text-ink">{t.admin.openBalanceTitle}</h2>
        {balances.length === 0 ? (
          <EmptyState title={t.admin.openBalanceTitle} body={t.admin.openBalanceEmpty} />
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
                    {balance.rows} {t.admin.tableRows.toLowerCase()}
                    {balance.oldestAt ? ` · ${formatDateTime(new Date(balance.oldestAt))}` : ""}
                  </p>
                </Card>
              ),
            )}
          </div>
        )}
        {canSettle && balances.length > 0 ? (
          <p className="max-w-[70ch] text-caption text-muted">{t.admin.settleIntro}</p>
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-title text-ink">{t.admin.ledgerTitle}</h2>
        {ledger.length === 0 ? (
          <EmptyState title={t.admin.ledgerTitle} body={t.admin.ledgerEmpty} />
        ) : (
          <>
            <p className="text-caption text-muted">
              {t.admin.showingLatest.replace("{count}", String(ledger.length))}
            </p>
            <Table label={t.admin.ledgerTitle}>
              <thead>
                <tr>
                  <Th>{t.admin.tableBooking}</Th>
                  <Th>{t.admin.tablePro}</Th>
                  <Th right>{t.admin.detailAmount}</Th>
                  <Th right>{t.admin.detailCommission}</Th>
                  <Th>{t.admin.tableStatus}</Th>
                  <Th>{t.admin.auditWhen}</Th>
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
                      {formatNpr(
                        effectiveCommissionPaisa(entry.commissionPaisa, entry.adjustmentPaisa),
                      )}
                    </Td>
                    <Td>
                      <Badge tone={entry.isSettled ? "success" : "accent"}>
                        {entry.isSettled ? t.admin.ledgerSettled : t.admin.ledgerOpen}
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
                      {formatNpr(
                        effectiveCommissionPaisa(entry.commissionPaisa, entry.adjustmentPaisa),
                      )}{" "}
                      · {formatNpr(entry.grossPaisa)}
                    </span>
                    <Badge tone={entry.isSettled ? "success" : "accent"}>
                      {entry.isSettled ? t.admin.ledgerSettled : t.admin.ledgerOpen}
                    </Badge>
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-title text-ink">{t.admin.cashTitle}</h2>
        <p className="max-w-[70ch] text-body-sm text-ink-2">{t.admin.cashIntro}</p>
        {reconciliation.length === 0 ? (
          <EmptyState title={t.admin.cashTitle} body={t.admin.cashEmpty} />
        ) : (
          <>
            <Table label={t.admin.cashTitle}>
              <thead>
                <tr>
                  <Th>{t.admin.cashDate}</Th>
                  <Th right>{t.admin.cashJobs}</Th>
                  <Th right>{t.admin.detailAmount}</Th>
                  <Th right>{t.admin.detailCommission}</Th>
                  <Th right>{t.admin.cashNet}</Th>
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
{day.jobs} {t.admin.cashJobs.toLowerCase()} · {formatNpr(day.grossPaisa)} ·{" "}
                    {t.admin.detailCommission.toLowerCase()} {formatNpr(day.commissionPaisa)}
                  </p>
                  <p className="text-caption text-muted">
                    {t.admin.cashNet}: {formatNpr(day.netPaisa)}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-title text-ink">{t.admin.payoutsTitle}</h2>
        <p className="max-w-[70ch] text-body-sm text-ink-2">{t.admin.payoutsIntro}</p>
        {payouts.length === 0 ? (
          <EmptyState title={t.admin.payoutsTitle} body={t.admin.payoutsEmpty} />
        ) : (
          <>
            <Table label={t.admin.payoutsTitle}>
              <thead>
                <tr>
                  <Th>{t.admin.payoutsPro}</Th>
                  <Th right>{t.admin.payoutsJobs}</Th>
                  <Th right>{t.admin.payoutsGross}</Th>
                  <Th right>{t.admin.payoutsCommission}</Th>
                  <Th right>{t.admin.payoutsNet}</Th>
                  <Th right>{t.admin.payoutsOnline}</Th>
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
{payout.jobs} {t.admin.payoutsJobs.toLowerCase()} · {formatNpr(payout.grossPaisa)} ·{" "}
                    {t.admin.payoutsCommission.toLowerCase()} {formatNpr(payout.commissionPaisa)}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-title text-ink">{t.admin.settlementsTitle}</h2>
        {settlements.length === 0 ? (
          <EmptyState title={t.admin.settlementsTitle} body={t.admin.settlementsEmpty} />
        ) : (
          <>
            <p className="text-caption text-muted">
              {t.admin.showingLatest.replace("{count}", String(settlements.length))}
            </p>
            <Table label={t.admin.settlementsTitle}>
              <thead>
                <tr>
                  <Th>{t.admin.settlementPro}</Th>
                  <Th>{t.admin.settlementKind}</Th>
                  <Th right>{t.admin.settlementAmount}</Th>
                  <Th right>{t.admin.settlementRows}</Th>
                  <Th>{t.admin.settlementNote}</Th>
                  <Th>{t.admin.auditWhen}</Th>
                </tr>
              </thead>
              <tbody>
                {settlements.map((settlement) => (
                  <tr key={settlement.id}>
                    <Td>{settlement.workerName}</Td>
                    <Td>
                      <Badge tone={settlement.kind === "PAYOUT" ? "success" : "info"}>
                        {settlement.kind === "PAYOUT"
                          ? t.admin.settlementPayout
                          : t.admin.settlementCollection}
                      </Badge>
                    </Td>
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
{settlement.rows} {t.admin.settlementRows.toLowerCase()} · {settlement.note}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      {canSettle ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-title text-ink">{t.admin.adjustmentTitle}</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <AdjustmentCard />
          </div>
        </section>
      ) : null}
    </div>
  );
}
