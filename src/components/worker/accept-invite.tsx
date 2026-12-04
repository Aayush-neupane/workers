"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, buttonClasses } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function AcceptInvite({ token }: { token: string }) {
  const t = useDict();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function accept() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ accepted: boolean }>("/api/v1/worker/invites/accept", { token });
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
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button disabled={busy} onClick={() => void accept()}>
        {t.worker.joinAction}
      </Button>
    </div>
  );
}
