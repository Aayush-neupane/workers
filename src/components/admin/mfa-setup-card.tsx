"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

/** Office TOTP setup (support, verification, admin). The secret is shown once; the code proves it works. */
export function MfaSetupCard({ enabled }: { enabled: boolean }) {
  const t = useDict();
  const router = useRouter();
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [copied, setCopied] = useState(false);
  const clearTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(clearTimer.current), []);

  async function start() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ secret: string; uri: string }>(
      "/api/v1/admin/auth/mfa/setup",
      {},
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setSetup(result.data);
    setShowSecret(false);
    setCopied(false);
    window.clearTimeout(clearTimer.current);
    clearTimer.current = window.setTimeout(() => {
      setSetup(null);
      setShowSecret(false);
    }, 60_000);
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ enabled: boolean }>("/api/v1/admin/auth/mfa/verify", {
      token,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(true);
    setSetup(null);
    setToken("");
    router.refresh();
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-heading text-ink">{t.admin.mfaTitle}</h2>
        <Badge tone={done ? "success" : "accent"}>
          {done ? t.admin.mfaEnabled : t.admin.mfaOff}
        </Badge>
      </div>
      <p className="text-body-sm text-ink-2">{t.admin.mfaBody}</p>

      {done ? (
        <p className="text-body-sm text-success">{t.admin.mfaEnabledNote}</p>
      ) : setup ? (
        <div className="flex flex-col gap-3">
          <div className="rounded-control bg-surface-2 p-3">
            <p className="mono-label text-muted">{t.admin.mfaSecret}</p>
            <p className="mt-1 font-mono text-body-sm break-all text-ink">
              {showSecret ? setup.secret : "••••••••••••••••"}
            </p>
            <p className="mt-2 text-caption text-muted">{t.admin.mfaBody}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                aria-pressed={showSecret}
                onClick={() => setShowSecret((v) => !v)}
              >
                {showSecret ? "Hide" : "Show"}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(setup.secret)
                    .then(() => setCopied(true))
                    .catch(() => setError(t.rewards.copyFailed));
                }}
              >
                {copied ? t.rewards.copied : t.rewards.copy}
              </Button>
            </div>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-caption text-muted">{t.admin.mfaCode}</span>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              value={token}
              maxLength={6}
              onChange={(event) => setToken(event.target.value.replace(/\D/g, ""))}
              className="min-h-11 w-40 rounded-control border border-control-line bg-surface px-3 font-mono text-heading tracking-[0.3em] text-ink"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={busy || token.length !== 6} onClick={() => void confirm()}>
              {busy ? t.admin.mfaSaving : t.admin.mfaConfirm}
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setSetup(null)}>
              {t.admin.mfaCancel}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          size="sm"
          className="self-start"
          disabled={busy}
          onClick={() => void start()}
        >
          {busy ? t.admin.mfaSaving : t.admin.mfaStart}
        </Button>
      )}

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </Card>
  );
}
