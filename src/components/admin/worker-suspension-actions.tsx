"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function WorkerSuspensionActions({
  workerId,
  suspended,
}: {
  workerId: string;
  suspended: boolean;
}) {
  const t = useDict();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  const armTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(armTimer.current), []);

  function armOrSubmit() {
    if (!armed) {
      setArmed(true);
      window.clearTimeout(armTimer.current);
      armTimer.current = window.setTimeout(() => setArmed(false), 5_000);
      return;
    }
    setArmed(false);
    window.clearTimeout(armTimer.current);
    void submit();
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const result = await postJson<{ updated: boolean }>(
        `/api/v1/admin/workers/${workerId}/suspend`,
        { suspend: !suspended, reason: reason.trim() },
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setReason("");
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-display text-heading text-ink">{t.admin.suspendTitle}</h2>
      <p className="text-body-sm text-ink-2">
        {suspended ? t.admin.restoreHint : t.admin.suspendHint}
      </p>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.suspendReason}</span>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
          maxLength={300}
          className="rounded-control border border-control-line bg-surface px-3 py-2 text-body text-ink"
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
        onClick={() => armOrSubmit()}
      >
        {armed ? `${suspended ? t.admin.restoreAction : t.admin.suspendAction} — Tap again to confirm` : suspended ? t.admin.restoreAction : t.admin.suspendAction}
      </Button>
    </Card>
  );
}
