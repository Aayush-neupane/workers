"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import type { StaffRow } from "@/features/admin/staff";

const ROLES = ["SUPPORT", "VERIFICATION", "ADMIN", "SUPERADMIN"] as const;

export function StaffRoleForm({ staff }: { staff: StaffRow }) {
  const t = useDict();
  const router = useRouter();
  const [roles, setRoles] = useState<string[]>(staff.roles);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function toggle(role: string) {
    setRoles((current) =>
      current.includes(role) ? current.filter((entry) => entry !== role) : [...current, role],
    );
  }

  async function submit() {
    setBusy(true);
    setError(null);
    setDone(false);
    const result = await postJson<{ updated: boolean }>("/api/v1/admin/staff", {
      userId: staff.id,
      roles,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(true);
    router.refresh();
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-[18px] font-semibold text-ink">
          {staff.name || staff.phone}
        </p>
        <span className="font-mono text-body-sm text-ink-2">{staff.phone}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {ROLES.map((role) => (
          <label
            key={role}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-pill border px-4 text-body-sm font-medium transition-colors ${
              roles.includes(role)
                ? "border-brand-700 bg-brand-700 text-white"
                : "border-line bg-surface text-ink-2"
            }`}
          >
            <input
              type="checkbox"
              checked={roles.includes(role)}
              onChange={() => toggle(role)}
              className="size-4 accent-brand-700"
            />
            {role.charAt(0) + role.slice(1).toLowerCase()}
          </label>
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="text-body-sm text-success">
          {t.admin.staffSaved}
        </p>
      ) : null}
      <div>
        <Button size="sm" disabled={busy} onClick={() => void submit()}>
          {t.admin.staffSave}
        </Button>
      </div>
    </Card>
  );
}
