"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function InviteForm({ services }: { services: { slug: string; name: string }[] }) {
  const t = useDict();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [serviceSlug, setServiceSlug] = useState(services[0]?.slug ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState<{ path: string; expiresAt: string } | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ path: string; expiresAt: string }>(
      "/api/v1/admin/workers/invites",
      { name: name.trim(), phone: phone.trim(), serviceSlug },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setInvite(result.data);
    setName("");
    setPhone("");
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
          className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.proPhone}</span>
        <input
          value={phone}
          inputMode="numeric"
          onChange={(event) => setPhone(event.target.value)}
          className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.proService}</span>
        <select
          value={serviceSlug}
          onChange={(event) => setServiceSlug(event.target.value)}
          className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
        >
          {services.map((service) => (
            <option key={service.slug} value={service.slug}>
              {service.name}
            </option>
          ))}
        </select>
      </label>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}

      {invite ? (
        <div className="flex flex-col gap-1 rounded-control bg-surface-2 p-3">
          <p className="text-body-sm text-ink">{t.admin.inviteSent}</p>
          <a href={invite.path} className="break-all text-body-sm text-ink-2 underline underline-offset-4">
            {t.admin.inviteLink}: {invite.path}
          </a>
        </div>
      ) : null}

      <Button size="sm" disabled={busy || name.trim().length < 2 || phone.trim().length < 10} onClick={() => void submit()}>
        {t.admin.sendInvite}
      </Button>
    </Card>
  );
}
