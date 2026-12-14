"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fill } from "@/i18n/en";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import { safeInternalPath } from "@/lib/paths";

type Audience = "customers" | "pros" | "everyone";

export function BroadcastForm({
  counts,
}: {
  counts: { customers: number; pros: number; everyone: number };
}) {
  const t = useDict();
  const [audience, setAudience] = useState<Audience>("customers");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [href, setHref] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<number | null>(null);

  const labels: Record<Audience, string> = {
    customers: t.admin.broadcastCustomers,
    pros: t.admin.broadcastPros,
    everyone: t.admin.broadcastEveryone,
  };

  async function submit() {
    const trimmedHref = href.trim();
    const safeHref = trimmedHref ? safeInternalPath(trimmedHref, "") : "";
    if (trimmedHref && safeHref !== trimmedHref) {
      setError("Check the fields and try again.");
      return;
    }
    setBusy(true);
    setError(null);
    setSent(null);
    try {
      const result = await postJson<{ recipients: number }>("/api/v1/admin/broadcast", {
        audience,
        title: title.trim(),
        body: body.trim(),
        href: safeHref,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setSent(result.data.recipients);
      setTitle("");
      setBody("");
      setHref("");
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.broadcastAudience}</span>
        <select
          value={audience}
          onChange={(event) => setAudience(event.target.value as Audience)}
          className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        >
          {(Object.keys(labels) as Audience[]).map((key) => (
            <option key={key} value={key}>
              {labels[key]} · {fill(t.admin.broadcastReach, { count: counts[key] })}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.broadcastTitleLabel}</span>
        <input
          value={title}
          maxLength={80}
          onChange={(event) => setTitle(event.target.value)}
          className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.broadcastBody}</span>
        <textarea
          value={body}
          maxLength={400}
          rows={4}
          onChange={(event) => setBody(event.target.value)}
          className="rounded-control border border-control-line bg-surface px-3 py-2 text-body text-ink"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.broadcastHref}</span>
        <input
          value={href}
          maxLength={200}
          placeholder="/services"
          onChange={(event) => setHref(event.target.value)}
          className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        />
        <span className="text-caption text-muted">{t.admin.broadcastHrefHint}</span>
      </label>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      {sent !== null ? (
        <p role="status" className="text-body-sm text-success">
          {fill(t.admin.broadcastSent, { count: sent })}
        </p>
      ) : null}

      <div>
        <Button
          size="sm"
          disabled={busy || title.trim().length < 3 || body.trim().length < 3}
          onClick={() => void submit()}
        >
          {t.admin.broadcastSend}
        </Button>
      </div>
    </Card>
  );
}
