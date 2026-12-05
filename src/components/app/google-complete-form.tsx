"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import { isOfficeRoles } from "@/features/auth/cookies";

const CONSENT_VERSION = "2026-12-01";

type Step = "phone" | "code";

/** Phone + OTP that finishes a Google sign-in. The Google email alone is not enough. */
export function GoogleCompleteForm({ next }: { next: string }) {
  const t = useDict();
  const router = useRouter();
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function requestCode() {
    setBusy(true);
    setError(null);
    const result = await postJson<{ message: string }>("/api/v1/auth/otp/request", {
      phone: phone.trim(),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setPhone(phone.trim());
    setNotice(result.data.message);
    setStep("code");
  }

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await postJson<
      { user: { id: string; roles: string[] }; next: string } | { mfaRequired: true; next: string }
    >("/api/v1/auth/google/complete", { phone: phone.trim(), code, next });
    if (!result.ok) {
      setBusy(false);
      setError(result.message);
      return;
    }

    if ("mfaRequired" in result.data) {
      setBusy(false);
      router.replace(`/signin/mfa?next=${encodeURIComponent(result.data.next)}` as never);
      return;
    }

    await postJson("/api/v1/consent", { kind: "TERMS", version: CONSENT_VERSION, granted: true });
    await postJson("/api/v1/consent", { kind: "PRIVACY", version: CONSENT_VERSION, granted: true });

    setBusy(false);
    router.replace(
      (isOfficeRoles(result.data.user.roles) ? "/admin" : result.data.next) as never,
    );
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      {step === "phone" ? (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-body-sm font-medium text-ink">{t.auth.phoneLabel}</span>
            <input
              value={phone}
              inputMode="numeric"
              autoComplete="tel"
              onChange={(event) => setPhone(event.target.value)}
              className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-[16px] text-ink"
            />
            <span className="text-caption text-muted">{t.auth.googlePhoneHint}</span>
          </label>
          <Button
            size="sm"
            disabled={busy || phone.trim().length < 10}
            onClick={() => void requestCode()}
          >
            {busy ? "Sending…" : t.auth.sendCode}
          </Button>
        </>
      ) : (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-body-sm font-medium text-ink">{t.auth.codeLabel}</span>
            <input
              value={code}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              className="min-h-12 rounded-control border border-control-line bg-surface px-3 font-mono text-[20px] tracking-[0.3em] text-ink"
            />
            <span className="text-caption text-muted">{t.auth.googlePhoneHint}</span>
          </label>
          <Button size="sm" disabled={busy || code.length !== 6} onClick={() => void submit()}>
            {busy ? "Checking…" : t.auth.googleFinish}
          </Button>
          <button
            type="button"
            onClick={() => {
              setStep("phone");
              setCode("");
              setNotice(null);
              setError(null);
            }}
            className="min-h-11 self-start text-body-sm text-muted underline underline-offset-4"
          >
            {t.auth.changeNumber}
          </button>
        </>
      )}

      <div aria-live="polite" className="min-h-6">
        {notice && !error ? <p className="text-body-sm text-ink-2">{notice}</p> : null}
        {error ? (
          <p role="alert" className="text-body-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
