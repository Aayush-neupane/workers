"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function InviteForm({ categories }: { categories: { slug: string; name: string }[] }) {
  const t = useDict();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [categorySlug, setCategorySlug] = useState(categories[0]?.slug ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [invite, setInvite] = useState<{ code: string; expiresAt: string } | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    setCopied(false);
    let result: Awaited<ReturnType<typeof postJson<{ code: string; expiresAt: string }>>>;
    try {
      result = await postJson<{ code: string; expiresAt: string }>("/api/v1/admin/workers/invites", {
        name: name.trim(),
        phone: phone.trim(),
        categorySlug,
      });
    } catch {
      setBusy(false);
      setError(t.auth.errorGeneric);
      return;
    }
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setInvite(result.data);
    setName("");
    setPhone("");
  }

  async function copy() {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(invite.code);
      setCopied(true);
      setError(null);
    } catch {
      setCopied(false);
      setError(t.rewards.copyFailed);
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-heading text-ink">{t.admin.invitedTitle}</h2>
        <p className="text-body-sm text-ink-2">{t.admin.invitedIntro}</p>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.proName}</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.proPhone}</span>
        <input
          value={phone}
          inputMode="numeric"
          onChange={(event) => setPhone(event.target.value)}
          className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.proCategory}</span>
        <select
          value={categorySlug}
          onChange={(event) => setCategorySlug(event.target.value)}
          className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
        >
          {categories.map((category) => (
            <option key={category.slug} value={category.slug}>
              {category.name}
            </option>
          ))}
        </select>
        <span className="text-caption text-muted">{t.admin.proCategoryHint}</span>
      </label>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}

      {invite ? (
        <div className="flex flex-col gap-2 rounded-control bg-surface-2 p-3">
          <p className="text-body-sm text-ink">{t.admin.inviteSent}</p>
          <p className="font-mono text-display-lg leading-none tracking-[0.18em] text-ink">{invite.code}</p>
          <p className="text-caption text-muted">{t.admin.inviteCodeHint}</p>
          <Button size="sm" variant="secondary" onClick={() => void copy()}>
            {copied ? t.admin.inviteCopied : t.admin.inviteCopy}
          </Button>
        </div>
      ) : null}

      <Button size="sm" disabled={busy || name.trim().length < 2 || phone.trim().length < 10} onClick={() => void submit()}>
        {t.admin.sendInvite}
      </Button>
    </Card>
  );
}
