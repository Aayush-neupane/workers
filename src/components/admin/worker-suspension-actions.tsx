"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { en } from "@/i18n/en";
import { postJson } from "@/lib/client-api";

export function WorkerSuspensionActions({
  workerId,
  suspended,
}: {
  workerId: string;
  suspended: boolean;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ updated: boolean }>(
      `/api/v1/admin/workers/${workerId}/suspend`,
      { suspend: !suspended, reason: reason.trim() },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setReason("");
    router.refresh();
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-display text-heading text-ink">{en.admin.suspendTitle}</h2>
      <p className="text-body-sm text-ink-2">
        {suspended ? en.admin.restoreHint : en.admin.suspendHint}
      </p>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{en.admin.suspendReason}</span>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          maxLength={300}
          className="rounded-control border border-control-line bg-surface px-3 py-2 text-[16px] text-ink"
        />
      </label>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}

      <Button
        variant={suspended ? "secondary" : "danger"}
        size="sm"
        disabled={busy || reason.trim().length < 5}
        onClick={() => void submit()}
      >
        {suspended ? en.admin.restoreAction : en.admin.suspendAction}
      </Button>
    </Card>
  );
}
