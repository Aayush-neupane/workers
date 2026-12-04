"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import { formatNpr, paisaToRupees, parseRupeesToPaisa } from "@/lib/money";

export function SettlementCard({
  workerId,
  name,
  openPaisa,
  rows,
}: {
  workerId: string;
  name: string;
  openPaisa: number;
  rows: number;
}) {
  const t = useDict();
  const router = useRouter();
  const [amount, setAmount] = useState(paisaToRupees(openPaisa));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit() {
    let amountPaisa: number;
    try {
      amountPaisa = parseRupeesToPaisa(amount);
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "Check the amount.");
      return;
    }

    setBusy(true);
    setError(null);
    const result = await postJson<{ amountPaisa: number }>("/api/v1/admin/finance/settlements", {
      workerId,
      amountPaisa,
      note: note.trim(),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(true);
    router.refresh();
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h3 className="font-display text-heading text-ink">{name}</h3>
          <p className="text-caption text-muted">
            {rows} {t.admin.tableRows.toLowerCase()} · {t.admin.tableOpen}
          </p>
        </div>
        <span className="font-mono tabular text-price text-ink">{formatNpr(openPaisa)}</span>
      </div>

      {done ? (
        <p className="text-body-sm text-success">{t.admin.settleDone}</p>
      ) : (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.amountLabel}</span>
            <input
              value={amount}
              inputMode="decimal"
              onChange={(event) => setAmount(event.target.value)}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.settleNote}</span>
            <input
              value={note}
              maxLength={300}
              onChange={(event) => setNote(event.target.value)}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
            />
          </label>
          {error ? (
            <p role="alert" className="text-body-sm text-danger">
              {error}
            </p>
          ) : null}
          <Button size="sm" disabled={busy || note.trim().length < 5} onClick={() => void submit()}>
            {t.admin.settleAction}
          </Button>
        </>
      )}
    </Card>
  );
}
