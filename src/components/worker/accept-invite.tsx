"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, buttonClasses } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function AcceptInvite() {
  const t = useDict();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function accept() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ accepted: boolean }>("/api/v1/worker/invites/accept", { code });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(true);
    router.refresh();
  }

  if (done) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-body text-ink">{t.worker.joined}</p>
        <Link href="/worker/profile" className={buttonClasses("primary")}>
          {t.worker.goToProfile}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="text-body-sm font-medium text-ink">{t.worker.inviteCodeLabel}</span>
        <input
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
          maxLength={8}
          autoComplete="one-time-code"
          className="min-h-13 rounded-control border border-control-line bg-surface px-3 font-mono text-[22px] tracking-[0.18em] text-ink"
        />
        <span className="text-caption text-muted">{t.worker.inviteCodeHint}</span>
      </label>
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button disabled={busy || code.length !== 8} onClick={() => void accept()}>
        {t.worker.joinAction}
      </Button>
    </div>
  );
}
