"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

type Action = "cancel" | "override-complete" | "no-show";

export function BookingOfficeActions({
  bookingId,
  canCancel,
  canOverride,
  canNoShow,
}: {
  bookingId: string;
  canCancel: boolean;
  canOverride: boolean;
  canNoShow: boolean;
}) {
  const t = useDict();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: Action) {
    setBusy(action);
    setError(null);
    const result = await postJson<{ cancelled?: boolean; completed?: boolean }>(
      `/api/v1/admin/bookings/${bookingId}/${action}`,
      { reason: reason.trim() },
    );
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setReason("");
    router.refresh();
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-display text-heading text-ink">{t.admin.detailActions}</h2>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.actionReason}</span>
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

      {canCancel ? (
        <div className="flex flex-col gap-1">
          <Button
            variant="danger"
            size="sm"
            disabled={busy !== null || reason.trim().length < 5}
            onClick={() => void run("cancel")}
          >
            {t.admin.cancelAction}
          </Button>
          <p className="text-caption text-muted">{t.admin.cancelHint}</p>
        </div>
      ) : null}

      {canNoShow ? (
        <div className="flex flex-col gap-1 border-t border-line pt-3">
          <Button
            variant="secondary"
            size="sm"
            disabled={busy !== null || reason.trim().length < 5}
            onClick={() => void run("no-show")}
          >
            {t.admin.noShowAction}
          </Button>
          <p className="text-caption text-muted">{t.admin.noShowHint}</p>
        </div>
      ) : null}

      {canOverride ? (
        <div className="flex flex-col gap-1 border-t border-line pt-3">
          <Button
            size="sm"
            disabled={busy !== null || reason.trim().length < 5}
            onClick={() => void run("override-complete")}
          >
            {t.admin.overrideAction}
          </Button>
          <p className="text-caption text-muted">{t.admin.overrideHint}</p>
        </div>
      ) : null}
    </Card>
  );
}
