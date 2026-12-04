"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function SupportTicketActions({
  ticketId,
  resolved,
}: {
  ticketId: string;
  resolved: boolean;
}) {
  const t = useDict();
  const router = useRouter();
  const [reply, setReply] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"reply" | "resolve" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function sendReply() {
    setBusy("reply");
    setError(null);
    const result = await postJson<{ replied: boolean }>(`/api/v1/admin/support/${ticketId}/reply`, {
      body: reply.trim(),
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setReply("");
    router.refresh();
  }

  async function resolve() {
    setBusy("resolve");
    setError(null);
    const result = await postJson<{ resolved: boolean }>(`/api/v1/admin/support/${ticketId}/resolve`, {
      note: note.trim(),
    });
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setNote("");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.ticketReply}</span>
          <textarea
            value={reply}
            rows={4}
            maxLength={2000}
            placeholder={t.admin.ticketReplyPlaceholder}
            onChange={(event) => setReply(event.target.value)}
            className="rounded-control border border-control-line bg-surface px-3 py-2 text-[16px] text-ink"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {t.admin.cannedReplies.map((canned, index) => (
            <button
              key={canned}
              type="button"
              onClick={() => setReply(canned)}
              aria-label={canned}
              className="min-h-11 rounded-control border border-line bg-surface-2 px-2.5 text-caption text-ink-2"
            >
              {`${t.admin.ticketReply} ${index + 1}`}
            </button>
          ))}
        </div>
        <Button size="sm" disabled={busy !== null || reply.trim().length === 0} onClick={() => void sendReply()}>
          {t.admin.ticketSend}
        </Button>
      </div>

      {!resolved ? (
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.ticketResolveNote}</span>
            <input
              value={note}
              maxLength={300}
              onChange={(event) => setNote(event.target.value)}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
            />
          </label>
          <Button size="sm" variant="secondary" disabled={busy !== null || note.trim().length < 5} onClick={() => void resolve()}>
            {t.admin.ticketResolve}
          </Button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
