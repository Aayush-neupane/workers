"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { normalizePhone } from "@/features/auth/phone";
import { isOfficeRoles } from "@/features/auth/cookies";
import { postJson } from "@/lib/client-api";
import { useDict } from "@/i18n/client";

const CONSENT_VERSION = "2026-12-01";
const RESEND_SECONDS = 60;

type Step = "phone" | "code" | "mfa";

export function SignInForm({ next = "/account" }: { next?: string }) {
  const t = useDict();
  const router = useRouter();
  const phoneId = useId();
  const codeId = useId();

  const [step, setStep] = useState<Step>("phone");
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaTicket, setMfaTicket] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  async function requestCode() {
    setError(null);
    setFieldErrors({});

    const normalized = normalizePhone(phone);
    if (!normalized) {
      setFieldErrors({ phone: [t.auth.phoneInvalid] });
      return;
    }

    setBusy(true);
    const result = await postJson<{ message: string }>("/api/v1/auth/otp/request", {
      phone: normalized,
    });
    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      if (result.fieldErrors) setFieldErrors(result.fieldErrors);
      return;
    }

    setPhone(normalized);
    setStep("code");
    setNotice(result.data.message);
    setSecondsLeft(RESEND_SECONDS);
  }

  async function verifyCode() {
    setError(null);
    setFieldErrors({});
    setBusy(true);

    const result = await postJson<{
      user?: { id: string; roles: string[] };
      mfaRequired?: boolean;
      mfaTicket?: string;
    }>("/api/v1/auth/otp/verify", {
      phone,
      code,
      intent: mode,
      channel: "web",
    });

    if (!result.ok) {
      setBusy(false);
      if (result.code === "ACCOUNT_EXISTS") {
        setMode("login");
        setStep("phone");
        setCode("");
        setNotice(t.auth.accountExists);
        return;
      }
      if (result.code === "ACCOUNT_NOT_FOUND") {
        setMode("signup");
        setStep("phone");
        setCode("");
        setNotice(t.auth.accountNotFound);
        return;
      }
      setError(result.message);
      if (result.fieldErrors) setFieldErrors(result.fieldErrors);
      return;
    }

    if (result.data.mfaRequired) {
      setMfaTicket(result.data.mfaTicket ?? "");
      setCode("");
      setStep("mfa");
      setBusy(false);
      setNotice(null);
      return;
    }

    await finishSignIn(result.data.user?.roles ?? []);
  }

  const [consentWarning, setConsentWarning] = useState<string | null>(null);

  async function finishSignIn(roles: string[]) {
    // Consent failure is surfaced inline and retried on the next attempt;
    // it does not block sign-in (the server also records consent at verify
    // where available). See NEEDED-DICT-KEYS: auth.consentWarning.
    const [terms, privacy] = await Promise.all([
      postJson("/api/v1/consent", { kind: "TERMS", version: CONSENT_VERSION, granted: true }),
      postJson("/api/v1/consent", { kind: "PRIVACY", version: CONSENT_VERSION, granted: true }),
    ]);
    if (!terms.ok || !privacy.ok) {
      setConsentWarning("We could not save your consent. It will be retried next time you sign in.");
    } else {
      setConsentWarning(null);
    }

    setBusy(false);
    router.replace((isOfficeRoles(roles) ? "/admin" : next) as never);
    router.refresh();
  }

  async function verifyMfa() {
    setError(null);
    setBusy(true);
    const result = await postJson<{ user: { id: string; roles: string[] } }>(
      "/api/v1/auth/mfa/verify",
      { ticket: mfaTicket, token: mfaCode, channel: "web" },
    );
    if (!result.ok) {
      setBusy(false);
      setError(result.message);
      return;
    }
    await finishSignIn(result.data.user.roles ?? []);
  }

  return (
    <div className="flex flex-col gap-6">
      {step === "phone" ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void requestCode();
          }}
        >
          <div className="flex gap-2">
            <button
              type="button"
              aria-pressed={mode === "signup"}
              onClick={() => {
                setMode("signup");
                setError(null);
                setNotice(null);
              }}
              className={
                mode === "signup"
                  ? "min-h-11 flex-1 rounded-control bg-brand-700 px-4 text-body font-medium text-white"
                  : "min-h-11 flex-1 rounded-control border border-control-line px-4 text-body font-medium text-ink"
              }
            >
              {t.auth.tabSignup}
            </button>
            <button
              type="button"
              aria-pressed={mode === "login"}
              onClick={() => {
                setMode("login");
                setError(null);
                setNotice(null);
              }}
              className={
                mode === "login"
                  ? "min-h-11 flex-1 rounded-control bg-brand-700 px-4 text-body font-medium text-white"
                  : "min-h-11 flex-1 rounded-control border border-control-line px-4 text-body font-medium text-ink"
              }
            >
              {t.auth.tabLogin}
            </button>
          </div>
          {mode === "login" ? <p className="text-body-sm text-ink-2">{t.auth.loginIntro}</p> : null}

          <div className="flex flex-col gap-2">
            <label htmlFor={phoneId} className="text-body-sm font-medium text-ink">
              {t.auth.phoneLabel}
            </label>
            <input
              id={phoneId}
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              placeholder={t.auth.phonePlaceholder}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              aria-invalid={Boolean(fieldErrors.phone)}
              aria-describedby={fieldErrors.phone ? `${phoneId}-error` : undefined}
              className="min-h-13 w-full rounded-control border border-control-line bg-surface px-4 text-body text-ink placeholder:text-muted"
            />
            {fieldErrors.phone ? (
              <p id={`${phoneId}-error`} role="alert" className="text-body-sm text-danger">
                {fieldErrors.phone[0]}
              </p>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="min-h-12 rounded-control bg-brand-700 px-6 text-body font-medium text-white disabled:opacity-60"
          >
            {busy ? t.support.sending : t.auth.sendCode}
          </button>
        </form>
      ) : step === "code" ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void verifyCode();
          }}
        >
          <div className="flex flex-col gap-2">
            <label htmlFor={codeId} className="text-body-sm font-medium text-ink">
              {t.auth.codeLabel}
            </label>
            <input
              id={codeId}
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              aria-invalid={Boolean(error)}
              className="min-h-13 w-full rounded-control border border-control-line bg-surface px-4 font-mono text-title tracking-[0.3em] text-ink"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy || code.length !== 6}
              className="min-h-12 rounded-control bg-brand-700 px-6 text-body font-medium text-white disabled:opacity-60"
            >
              {busy ? "Checking…" : t.auth.verifyCode}
            </button>
            <button
              type="button"
              disabled={busy || secondsLeft > 0}
              onClick={() => void requestCode()}
              className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4 disabled:text-muted disabled:no-underline"
            >
              {secondsLeft > 0 ? t.auth.resendIn.replace("{seconds}", String(secondsLeft)) : t.auth.resend}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setStep("phone");
              setCode("");
              setError(null);
              setNotice(null);
            }}
            className="min-h-11 self-start text-body-sm text-muted underline underline-offset-4"
          >
            {t.auth.changeNumber}
          </button>
        </form>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void verifyMfa();
          }}
        >
          <div className="flex flex-col gap-2">
            <label htmlFor={`${codeId}-mfa`} className="text-body-sm font-medium text-ink">
              {t.auth.mfaTitle}
            </label>
            <p className="text-body-sm text-ink-2">{t.auth.mfaIntro}</p>
            <input
              id={`${codeId}-mfa`}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={mfaCode}
              onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, ""))}
              aria-invalid={Boolean(error)}
              className="min-h-13 w-full rounded-control border border-control-line bg-surface px-4 font-mono text-title tracking-[0.3em] text-ink"
            />
          </div>

          <button
            type="submit"
            disabled={busy || mfaCode.length !== 6}
            className="min-h-12 rounded-control bg-brand-700 px-6 text-body font-medium text-white disabled:opacity-60"
          >
            {busy ? "Checking…" : t.auth.verifyCode}
          </button>
        </form>
      )}

      {consentWarning ? (
        <p role="alert" className="text-body-sm text-danger">{consentWarning}</p>
      ) : null}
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
