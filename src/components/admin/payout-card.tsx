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
  lines,
}: {
  workerId: string;
  name: string;
  netPaisa: number;
  rows: number;
  lines: { ledgerId: string; bookingNo: string; netPaisa: number }[];
}) {
  const t = useDict();
  const router = useRouter();
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState<string[]>(lines.map((line) => line.ledgerId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const selectedNet = lines
    .filter((line) => selected.includes(line.ledgerId))
    .reduce((sum, line) => sum + line.netPaisa, 0);

  function toggle(ledgerId: string) {
    setSelected((current) =>
      current.includes(ledgerId)
        ? current.filter((id) => id !== ledgerId)
        : [...current, ledgerId],
    );
  }

  async function pay() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ amountPaisa: number }>("/api/v1/admin/finance/payouts", {
      workerId,
      note: note.trim(),
      ledgerIds: selected,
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
          {lines.length > 1 ? (
            <fieldset className="flex flex-col gap-1">
              <legend className="text-caption text-muted">
                {selected.length}/{lines.length} · {formatNpr(selectedNet)}
              </legend>
              {lines.map((line) => (
                <label
                  key={line.ledgerId}
                  className="flex min-h-11 cursor-pointer items-center gap-2 text-body-sm text-ink"
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(line.ledgerId)}
                    onChange={() => toggle(line.ledgerId)}
                    className="h-5 w-5 accent-[#007AA0]"
                  />
                  <span className="font-mono text-[13px]">{line.bookingNo}</span>
                  <span className="ml-auto font-mono text-[13px]">{formatNpr(line.netPaisa)}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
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
            disabled={busy || note.trim().length < 5 || selected.length === 0}
            onClick={() => void pay()}
          >
            {busy
              ? t.admin.payoutSaving
              : selected.length === lines.length
                ? t.admin.payoutAction
                : `${t.admin.payoutAction} (${selected.length})`}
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
