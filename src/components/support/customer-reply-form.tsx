"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function CustomerReplyForm({ ticketId }: { ticketId: string }) {
  const t = useDict();
  const router = useRouter();
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setPending(true);
    setError(null);
    const result = await postJson(`/api/v1/support/tickets/${ticketId}/reply`, {
      body: body.trim(),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setBody("");
    router.refresh();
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
