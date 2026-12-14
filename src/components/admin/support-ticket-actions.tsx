"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function SupportTicketActions({
  ticketId,
  resolved,
  canReply = true,
  canResolve = true,
}: {
  ticketId: string;
  resolved: boolean;
  canReply?: boolean;
  canResolve?: boolean;
}) {
  const t = useDict();
  const router = useRouter();
  const [reply, setReply] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState<"reply" | "resolve" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(): Promise<string | null> {
    if (!file) return null;
    const ticket = await postJson<{ key: string; uploadUrl: string }>(
      `/api/v1/support/tickets/${ticketId}/attachment`,
      { contentType: file.type, sizeBytes: file.size },
    );
    if (!ticket.ok) {
      setError(ticket.message);
      return null;
    }
    try {
      const response = await fetch(ticket.data.uploadUrl, {
        method: "PUT",
        headers: { "content-type": file.type },
        body: file,
      });
      if (!response.ok) {
        setError(t.support.attachFailed);
        return null;
      }
    } catch {
      setError(t.support.attachFailed);
      return null;
    }
    return ticket.data.key;
  }

  async function sendReply() {
    setBusy("reply");
    setError(null);
    try {
      const attachmentKey = await upload();
      if (file && !attachmentKey) return;
      const result = await postJson<{ replied: boolean }>(`/api/v1/admin/support/${ticketId}/reply`, {
        body: reply.trim(),
        ...(attachmentKey ? { attachmentKey } : {}),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setReply("");
      setFile(null);
      setFileKey((value) => value + 1);
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(null);
    }
  }

  async function resolve() {
    setBusy("resolve");
    setError(null);
    try {
      const result = await postJson<{ resolved: boolean }>(`/api/v1/admin/support/${ticketId}/resolve`, {
        note: note.trim(),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setNote("");
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {canReply ? (
      <div className="flex flex-col gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.ticketReply}</span>
          <textarea
            value={reply}
            rows={4}
            maxLength={2000}
            placeholder={t.admin.ticketReplyPlaceholder}
            onChange={(event) => setReply(event.target.value)}
            className="rounded-control border border-control-line bg-surface px-3 py-2 text-body text-ink"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.support.attachLabel}</span>
          <input
            key={fileKey}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="min-h-11 text-body-sm text-ink"
          />
          <span className="text-caption text-muted">{t.support.attachHint}</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {t.admin.cannedReplies.map((canned, index) => (
            <button
              key={index}
              type="button"
              onClick={() => setReply(canned)}
              aria-label={`${t.admin.ticketReply} ${index + 1}`}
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
      ) : null}

      {canResolve && !resolved ? (
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.ticketResolveNote}</span>
            <input
              value={note}
              maxLength={300}
              onChange={(event) => setNote(event.target.value)}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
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
