"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import type { VerificationQueueItem } from "@/features/worker/onboarding";

const PAYOUT_LABELS: Record<string, string> = {
  ESEWA: "eSewa",
  KHALTI: "Khalti",
  BANK: "Bank transfer",
};

function label(value: string): string {
  const text = value.replaceAll("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Queue copy says approved/rejected; the stored value is VERIFIED. */
function docStatusLabel(status: string): string {
  return status === "VERIFIED" ? "Approved" : label(status);
}

export function VerificationCard({ worker }: { worker: VerificationQueueItem }) {
  const t = useDict();
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function review(decision: "approve" | "reject") {
    setBusy(true);
    setError(null);
    const result = await postJson<{ reviewed: boolean }>(
      `/api/v1/admin/workers/${worker.workerId}/verify`,
      { decision, note: note.trim() || undefined },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-heading text-ink">{worker.name}</h2>
          <p className="text-body-sm text-ink-2">
            {worker.phone} · {worker.services.join(", ")}
          </p>
        </div>
        <Badge tone={worker.state === "REJECTED" ? "accent" : "info"}>
          {label(worker.state)}
        </Badge>
      </div>

      <div className="flex flex-col gap-1 text-body-sm text-ink-2">
        <span>
          {t.admin.payout}:{" "}
          {worker.payoutMethod ? PAYOUT_LABELS[worker.payoutMethod] ?? worker.payoutMethod : "—"}{" "}
          {worker.payoutAccountNoMasked ?? ""}
        </span>
        <span>
          {t.admin.availability}: {worker.availability.length} days a week
        </span>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.documents}</span>
        {worker.documents.length === 0 ? (
          <span className="text-body-sm text-muted">{t.worker.noDocuments}</span>
        ) : (
          <ul className="flex flex-col gap-1">
            {worker.documents.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center gap-2">
                {doc.url ? (
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-11 text-body-sm text-ink underline underline-offset-4"
                  >
                    {label(doc.kind)}
                  </a>
                ) : (
                  <span className="text-body-sm text-muted">{label(doc.kind)}</span>
                )}
                <Badge
                  tone={
                    doc.status === "VERIFIED"
                      ? "success"
                      : doc.status === "REJECTED"
                        ? "accent"
                        : "neutral"
                  }
                >
                  {docStatusLabel(doc.status)}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.reviewNote}</span>
        <input
          value={note}
          maxLength={300}
          onChange={(event) => setNote(event.target.value)}
          className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
        />
      </label>
      <p className="text-caption text-muted">{t.admin.rejectDocsNote}</p>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}

      <div className="flex gap-2">
        <Button size="sm" disabled={busy} onClick={() => void review("approve")}>
          {t.admin.approve}
        </Button>
        <Button variant="danger" size="sm" disabled={busy} onClick={() => void review("reject")}>
          {t.admin.reject}
        </Button>
      </div>
    </Card>
  );
}
