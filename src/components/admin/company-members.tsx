"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { deleteJson, postJson } from "@/lib/client-api";

type Member = { userId: string; name: string; phone: string; role: "OWNER" | "MEMBER" };

export function CompanyMembers({
  companyId,
  members,
}: {
  companyId: string;
  members: Member[];
}) {
  const t = useDict();
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"OWNER" | "MEMBER">("MEMBER");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ userId: string; name: string }>(
      `/api/v1/admin/companies/${companyId}/members`,
      { phone, role },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setPhone("");
    router.refresh();
  }

  async function remove(userId: string) {
    setBusy(true);
    setError(null);
    const result = await deleteJson<{ removed: boolean }>(
      `/api/v1/admin/companies/${companyId}/members`,
      { userId },
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <h2 className="font-display text-heading text-ink">{t.admin.companyMembers}</h2>
      <p className="text-body-sm text-ink-2">{t.admin.companyMembersHint}</p>
      {members.length === 0 ? (
        <p className="text-body-sm text-ink-2">{t.admin.companyNoMembers}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {members.map((member) => (
            <li key={member.userId} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="flex flex-col">
                <span className="text-body-sm font-medium text-ink">{member.name || "—"}</span>
                <span className="text-caption text-muted">
                  {member.phone} · {member.role}
                </span>
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => void remove(member.userId)}
              >
                {t.admin.companyMemberRemove}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.companyPhone}</span>
          <input
            inputMode="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-caption text-muted">{t.admin.companyMemberRole}</span>
          <select
            value={role}
            onChange={(event) => setRole(event.target.value as "OWNER" | "MEMBER")}
            className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
          >
            <option value="MEMBER">MEMBER</option>
            <option value="OWNER">OWNER</option>
          </select>
        </label>
        <Button size="sm" disabled={busy || phone.trim().length < 10} onClick={() => void add()}>
          {t.admin.companyMemberAdd}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </Card>
  );
}
