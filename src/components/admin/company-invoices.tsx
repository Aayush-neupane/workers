"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { patchJson, postJson } from "@/lib/client-api";
import { formatNpr } from "@/lib/money";

type Invoice = {
  id: string;
  invoiceNo: string;
  periodStart: string;
  periodEnd: string;
  status: string;
  totalPaisa: number;
  dueAt: string | null;
  createdAt: string;
};

function dateInput(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function CompanyInvoices({
  companyId,
  billingMode,
  invoices,
}: {
  companyId: string;
  billingMode: "CASH" | "MONTHLY";
  invoices: Invoice[];
}) {
  const t = useDict();
  const router = useRouter();
  const now = new Date();
  const [start, setStart] = useState(dateInput(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [end, setEnd] = useState(dateInput(now));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voidReasons, setVoidReasons] = useState<Record<string, string>>({});

  const startDate = new Date(`${start}T00:00:00+05:45`);
  const endDate = new Date(`${end}T23:59:59+05:45`);
  const datesOk =
    !Number.isNaN(startDate.getTime()) &&
    !Number.isNaN(endDate.getTime()) &&
    startDate.getTime() <= endDate.getTime();

  async function generate() {
    if (!datesOk) {
      setError("Check the fields and try again.");
      return;
    }
    setBusy("generate");
    setError(null);
    try {
      const result = await postJson<{ invoiceId: string; invoiceNo: string }>(
        `/api/v1/admin/companies/${companyId}/invoices`,
        { periodStart: startDate.toISOString(), periodEnd: endDate.toISOString() },
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(null);
    }
  }

  async function setStatus(invoiceId: string, action: "send" | "pay" | "void", reason?: string) {
    setBusy(invoiceId);
    setError(null);
    try {
      const result = await patchJson<{ updated: boolean }>(
        `/api/v1/admin/companies/${companyId}/invoices`,
        reason ? { invoiceId, action, reason } : { invoiceId, action },
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <h2 className="font-display text-heading text-ink">{t.admin.companyInvoices}</h2>
      {billingMode === "MONTHLY" ? (
        <div className="flex flex-wrap items-end gap-2">
          <p className="w-full text-caption text-muted">{t.admin.companyCreditNote}</p>
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.companyPeriodStart}</span>            <input
              type="date"
              value={start}
              onChange={(event) => setStart(event.target.value)}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.companyPeriodEnd}</span>
            <input
              type="date"
              value={end}
              onChange={(event) => setEnd(event.target.value)}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
            />
          </label>
          {!datesOk ? <p role="alert" className="text-body-sm text-danger">Check the fields and try again.</p> : null}
          <Button size="sm" disabled={busy === "generate" || !datesOk} onClick={() => void generate()}>
            {busy === "generate" ? t.admin.companyGenerating : t.admin.companyGenerate}
          </Button>
        </div>
      ) : (
        <p className="text-body-sm text-ink-2">{t.admin.companyCashNote}</p>
      )}

      {invoices.length === 0 ? (
        <p className="text-body-sm text-ink-2">{t.admin.companyNoInvoices}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {invoices.map((invoice) => (
            <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="flex flex-col">
                <span className="flex items-center gap-2">
                  <span className="font-mono text-body-sm text-ink">{invoice.invoiceNo}</span>
                  <Badge tone={invoice.status === "PAID" ? "success" : "info"}>{invoice.status}</Badge>
                  <Link
                    href={`/admin/companies/${companyId}/invoices/${invoice.id}`}
                    className="inline-flex min-h-11 items-center text-caption font-medium text-brand-700 underline underline-offset-4"
                  >
                    {t.admin.companyInvoiceView}
                  </Link>
                </span>
                <span className="text-caption text-muted">
                  {invoice.periodStart.slice(0, 10)} → {invoice.periodEnd.slice(0, 10)} ·{" "}
                  {formatNpr(invoice.totalPaisa)}
                </span>
              </span>
              {invoice.status !== "PAID" && invoice.status !== "VOID" ? (
                <span className="flex flex-wrap gap-2">
                  {invoice.status === "DRAFT" ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy === invoice.id}
                      onClick={() => void setStatus(invoice.id, "send")}
                    >
                      {t.admin.companyInvoiceSend}
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    disabled={busy === invoice.id}
                    onClick={() => void setStatus(invoice.id, "pay")}
                  >
                    {t.admin.companyInvoicePaid}
                  </Button>
                  <input
                    aria-label="Void reason"
                    placeholder="Void reason"
                    value={voidReasons[invoice.id] ?? ""}
                    onChange={(event) =>
                      setVoidReasons((current) => ({ ...current, [invoice.id]: event.target.value }))
                    }
                    className="min-h-11 w-32 rounded-control border border-control-line bg-surface px-2 text-body-sm text-ink"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy === invoice.id}
                    onClick={() => void setStatus(invoice.id, "void", voidReasons[invoice.id] || undefined)}
                  >
                    {t.admin.companyInvoiceVoid}
                  </Button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </Card>
  );
}
