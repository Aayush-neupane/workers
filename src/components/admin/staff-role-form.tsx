"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import type { StaffRow } from "@/features/admin/staff";
import { formatDateTime } from "@/lib/time";

const ROLES = ["SUPPORT", "VERIFICATION", "ADMIN", "SUPERADMIN"] as const;

export function StaffRoleForm({ staff }: { staff: StaffRow }) {
  const t = useDict();
  const router = useRouter();
  const [selectedRoles, setSelectedRoles] = useState<(typeof ROLES)[number][]>(
    ROLES.filter((entry) => staff.roles.includes(entry)),
  );

  function toggleRole(entry: (typeof ROLES)[number], checked: boolean) {
    setSelectedRoles((current) =>
      checked ? [...new Set([...current, entry])] : current.filter((r) => r !== entry),
    );
  }
  const [reason, setReason] = useState("");
  const [rolesReason, setRolesReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function saveRoles() {
    setBusy(true);
    setError(null);
    setDone(null);
    const result = await postJson<{ updated: boolean }>("/api/v1/admin/staff", {
      userId: staff.id,
      roles: selectedRoles,
      reason: rolesReason.trim(),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setRolesReason("");
    setDone(t.admin.staffSaved);
    router.refresh();
  }

  async function status(action: "suspend" | "restore" | "remove") {
    setBusy(true);
    setError(null);
    setDone(null);
    const result = await postJson<{ updated: boolean }>(
      `/api/v1/admin/staff/${staff.id}/status`,
      { action, reason: reason.trim() },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setReason("");
    setDone(t.admin.staffStatusSaved);
    router.refresh();
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <p className="font-display text-heading font-semibold text-ink">
            {staff.name || staff.phone}
          </p>
          <span className="font-mono text-body-sm text-ink-2">{staff.phone}</span>
        </div>
        <Badge tone={staff.isActive ? "success" : "accent"}>
          {staff.isActive ? t.admin.staffActive : t.admin.staffSuspended}
        </Badge>
      </div>

      <p className="text-caption text-muted">
        {t.admin.staffLastSeen}:{" "}
        {staff.lastSeenAt ? formatDateTime(new Date(staff.lastSeenAt)) : t.admin.staffNever}
      </p>

      <fieldset className="flex flex-col gap-2" disabled={!staff.isActive}>
        <legend className="text-caption text-muted">{t.admin.staffRole}</legend>
        <div className="flex flex-wrap gap-2">
          {ROLES.map((entry) => (
            <label key={entry} className="flex min-h-11 flex-1 items-center gap-2 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink">
              <input
                type="checkbox"
                checked={selectedRoles.includes(entry)}
                onChange={(event) => toggleRole(entry, event.target.checked)}
                className="size-5"
              />
              {t.admin.roles[entry]}
            </label>
          ))}
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.staffReason}</span>
          <textarea
            value={rolesReason}
            maxLength={300}
            rows={2}
            onChange={(event) => setRolesReason(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 py-2 text-body-sm text-ink"
          />
        </label>
        <div>
          <Button
            size="sm"
            disabled={
              busy || !staff.isActive || selectedRoles.length === 0 || rolesReason.trim().length < 5
            }
            onClick={() => void saveRoles()}
          >
            {t.admin.staffSave}
          </Button>
        </div>
      </fieldset>

      <details className="border-t border-line pt-3">
        <summary className="min-h-11 cursor-pointer text-body-sm font-medium text-ink">
          {t.admin.staffDangerTitle}
        </summary>
        <div className="mt-2 flex flex-col gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.staffReason}</span>
            <input
              value={reason}
              maxLength={300}
              onChange={(event) => setReason(event.target.value)}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {staff.isActive ? (
              <Button
                variant="danger"
                size="sm"
                disabled={busy || reason.trim().length < 5}
                onClick={() => void status("suspend")}
              >
                {t.admin.staffSuspend}
              </Button>
            ) : (
              <Button
                size="sm"
                disabled={busy || reason.trim().length < 5}
                onClick={() => void status("restore")}
              >
                {t.admin.staffRestore}
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={busy || reason.trim().length < 5}
              onClick={() => void status("remove")}
            >
              {t.admin.staffRemove}
            </Button>
          </div>
          <p className="text-caption text-muted">{t.admin.staffDangerHint}</p>
        </div>
      </details>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="text-body-sm text-success">
          {done}
        </p>
      ) : null}
    </Card>
  );
}
