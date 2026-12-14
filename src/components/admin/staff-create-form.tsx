"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

const ALL_ROLES = ["SUPPORT", "VERIFICATION", "ADMIN", "SUPERADMIN"] as const;

export function StaffCreateForm({ canGrantSuperadmin = false }: { canGrantSuperadmin?: boolean }) {
  const t = useDict();
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const ROLES = canGrantSuperadmin ? ALL_ROLES : ALL_ROLES.filter((r) => r !== "SUPERADMIN");
  const [role, setRole] = useState<(typeof ALL_ROLES)[number]>("SUPPORT");
  const [armed, setArmed] = useState(false);
  const armTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(armTimer.current), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function armOrSubmit() {
    if (!armed) {
      setArmed(true);
      window.clearTimeout(armTimer.current);
      armTimer.current = window.setTimeout(() => setArmed(false), 5_000);
      return;
    }
    setArmed(false);
    window.clearTimeout(armTimer.current);
    void submit();
  }

  async function submit() {
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      const result = await postJson<{ userId: string; created: boolean }>(
        "/api/v1/admin/staff/create",
        { phone: phone.trim(), name: name.trim(), role },
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
    } catch {
      setError(t.auth.errorGeneric);
      return;
    } finally {
      setBusy(false);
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
            className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.proName}</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-caption text-muted">{t.admin.staffRole}</span>
        <select
          value={role}
          onChange={(event) => setRole(event.target.value as (typeof ALL_ROLES)[number])}
          className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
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
        <Button size="sm" disabled={busy || phone.trim().length < 10} onClick={() => armOrSubmit()}>
          {armed
            ? `${phone.trim()} \u00b7 ${t.admin.roles[role]} \u2014 Tap again to confirm`
            : t.admin.staffAdd}
        </Button>
      </div>
    </Card>
  );
}
