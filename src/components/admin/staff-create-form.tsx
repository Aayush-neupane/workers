"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

const ROLES = ["SUPPORT", "VERIFICATION", "ADMIN", "SUPERADMIN"] as const;

export function StaffCreateForm() {
  const t = useDict();
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number]>("SUPPORT");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    setDone(false);
    const result = await postJson<{ userId: string; created: boolean }>(
      "/api/v1/admin/staff/create",
      { phone: phone.trim(), name: name.trim(), role },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setPhone("");
    setName("");
    setDone(true);
    router.refresh();
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-heading text-ink">{t.admin.staffAddTitle}</h2>
        <p className="text-body-sm text-ink-2">{t.admin.staffAddIntro}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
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
          <span className="text-caption text-muted">{t.admin.proName}</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.staffRole}</span>
        <select
          value={role}
          onChange={(event) => setRole(event.target.value as (typeof ROLES)[number])}
          className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
        >
          {ROLES.map((entry) => (
            <option key={entry} value={entry}>
              {t.admin.roles[entry]}
            </option>
          ))}
        </select>
      </label>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="text-body-sm text-success">
          {t.admin.staffAdded}
        </p>
      ) : null}

      <div>
        <Button size="sm" disabled={busy || phone.trim().length < 10} onClick={() => void submit()}>
          {t.admin.staffAdd}
        </Button>
      </div>
    </Card>
  );
}
