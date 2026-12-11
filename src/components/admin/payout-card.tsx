"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import { formatNpr } from "@/lib/money";

export function PayoutCard({
  workerId,
  name,
  netPaisa,
  rows,
}: {
  workerId: string;
  name: string;
  netPaisa: number;
  rows: number;
}) {
  const t = useDict();
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function pay() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ amountPaisa: number }>("/api/v1/admin/finance/payouts", {
      workerId,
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
            {rows} {t.admin.tableRows.toLowerCase()} · {t.admin.payoutCompany}
          </p>
        </div>
        <span className="font-mono tabular text-price text-ink">{formatNpr(netPaisa)}</span>
      </div>

      {done ? (
        <p className="text-body-sm text-success">{t.admin.payoutDone}</p>
      ) : (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.payoutNote}</span>
            <input
              value={note}
              maxLength={200}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t.admin.payoutNotePlaceholder}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
            />
          </label>
          <Button
            size="sm"
            disabled={busy || note.trim().length < 5}
            onClick={() => void pay()}
          >
            {busy ? t.admin.payoutSaving : t.admin.payoutAction}
          </Button>
          <p className="text-caption text-muted">{t.admin.payoutHint}</p>
        </>
      )}

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </Card>
  );
}
