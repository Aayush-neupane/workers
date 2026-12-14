"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { getJson, postJson } from "@/lib/client-api";
import { formatDateTime } from "@/lib/time";

type Message = {
  id: string;
  body: string;
  mine: boolean;
  senderName: string;
  createdAt: string;
};

/** Live-ish thread: loads on mount, sends, and polls lightly while open. */
export function MessageThread({
  bookingId,
  summary,
}: {
  bookingId: string;
  summary?: { title: string; lines: string[]; href: { path: string; label: string } } | null;
}) {
  const t = useDict();
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seqRef = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    const seq = ++seqRef.current;
    void getJson<{ messages: Message[] }>(`/api/v1/bookings/${bookingId}/messages`).then(
      (result) => {
        if (seq !== seqRef.current) return;
        if (!result.ok) return;
        const el = listRef.current;
        const nearBottom = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        const prevHeight = el?.scrollHeight ?? 0;
        setMessages(result.data.messages);
        if (el && !nearBottom) {
          requestAnimationFrame(() => {
            el.scrollTop += el.scrollHeight - prevHeight;
          });
        } else if (el) {
          requestAnimationFrame(() => {
            el.scrollTop = el.scrollHeight;
          });
        }
      },
    );
  }, [bookingId]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function send() {
    if (!draft.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await postJson<{ id: string }>(`/api/v1/bookings/${bookingId}/messages`, {
        body: draft.trim(),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setDraft("");
      load();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {summary ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-2 px-3 py-2">
          <div className="flex flex-col">
            <span className="text-caption text-muted">{summary.title}</span>
            {summary.lines.map((line) => (
              <span key={line} className="text-body-sm font-medium text-ink">
                {line}
              </span>
            ))}
          </div>
          <Link
            href={summary.href.path as never}
            className="inline-flex min-h-11 items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
          >
            {summary.href.label}
          </Link>
        </div>
      ) : null}
      <div ref={listRef} aria-live="polite" className="flex max-h-72 flex-col gap-2 overflow-y-auto">
        {messages === null ? (
          <p className="text-body-sm text-muted">{t.booking.messagesLoading}</p>
        ) : messages.length === 0 ? (
          <p className="text-body-sm text-ink-2">{t.booking.messagesEmpty}</p>
        ) : (
          messages.map((message) => (
            <div key={message.id} className={`flex flex-col ${message.mine ? "items-end" : "items-start"}`}>
              <p
                className={`max-w-[85%] rounded-card px-3 py-2 text-body-sm ${
                  message.mine ? "bg-brand-700 text-white" : "bg-surface-2 text-ink"
                }`}
              >
                {message.body}
              </p>
              <span className="text-caption text-muted">
                {message.senderName} · {formatDateTime(new Date(message.createdAt))}
              </span>
            </div>
          ))
        )}
      </div>

      <label className="flex flex-col gap-1">
        <span className="sr-only">{t.booking.messageLabel}</span>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={500}
          rows={2}
          placeholder={t.booking.messagePlaceholder}
          className="rounded-control border border-control-line bg-surface px-3 py-2 text-body text-ink placeholder:text-muted"
        />
      </label>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <p className="text-caption text-muted">{t.booking.messagesHint}</p>
        <Button size="sm" disabled={busy || draft.trim().length === 0} onClick={() => void send()}>
          {t.booking.messageSend}
        </Button>
      </div>
    </div>
  );
}
