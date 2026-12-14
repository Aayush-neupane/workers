"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

export function ReferralForm({ code }: { code: string }) {
  const t = useDict();
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const copyTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError(t.rewards.copyFailed);
    }
  }

  async function redeem() {
    setPending(true);
    setError(null);
    setMessage(null);
    const result = await postJson("/api/v1/rewards/referral", { code: input.trim() });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setInput("");
    setMessage(t.rewards.redeemDone);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 rounded-control border border-line bg-surface-2 p-3">
        <span className="font-mono text-body font-semibold tracking-wide text-ink">{code}</span>
        <Button variant="secondary" size="sm" className="ml-auto" onClick={() => void copy()}>
          {copied ? t.rewards.copied : t.rewards.copy}
        </Button>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-body-sm text-ink-2">{t.rewards.redeemLabel}</span>
        <div className="flex gap-2">
          <input
            value={input}
            maxLength={20}
            onChange={(event) => setInput(event.target.value.toUpperCase())}
            placeholder={t.rewards.redeemPlaceholder}
            className="min-h-11 flex-1 rounded-control border border-control-line bg-surface px-3 font-mono text-body-sm uppercase text-ink"
          />
          <Button size="sm" disabled={pending || input.trim().length < 4} onClick={() => void redeem()}>
            {t.rewards.redeem}
          </Button>
        </div>
      </label>

      {message ? <p className="text-body-sm text-success">{message}</p> : null}
      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
