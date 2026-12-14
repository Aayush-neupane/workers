"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

export function CustomerReplyForm({ ticketId }: { ticketId: string }) {
  const t = useDict();
  const router = useRouter();
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [pending, setPending] = useState(false);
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

  async function submit() {
    setPending(true);
    setError(null);
    try {
      const attachmentKey = await upload();
      if (file && !attachmentKey) return;
      const result = await postJson(`/api/v1/support/tickets/${ticketId}/reply`, {
        body: body.trim(),
        ...(attachmentKey ? { attachmentKey } : {}),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setBody("");
      setFile(null);
      setFileKey((value) => value + 1);
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1">
        <span className="text-body-sm font-medium text-ink">{t.support.replyLabel}</span>
        <textarea
          value={body}
          rows={3}
          maxLength={2000}
          onChange={(event) => setBody(event.target.value)}
          placeholder={t.support.replyPlaceholder}
          className="rounded-control border border-control-line bg-surface p-3 text-body-sm text-ink"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.support.attachLabel}</span>
        <input
          key={fileKey}
          type="file"
          accept={ACCEPT}
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          className="min-h-11 text-body-sm text-ink"
        />
        <span className="text-caption text-muted">{t.support.attachHint}</span>
      </label>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button size="sm" disabled={pending || body.trim().length < 1} onClick={() => void submit()}>
        {pending ? t.support.sending : t.support.reply}
      </Button>
    </div>
  );
}
