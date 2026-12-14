"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { patchJson, postJson } from "@/lib/client-api";
import type { WorkerOnboardingView } from "@/features/worker/onboarding";

const DOCUMENT_KINDS = [
  { value: "CITIZENSHIP" },
  { value: "PAN" },
  { value: "TRADE_CERTIFICATE" },
  { value: "PROFILE_PHOTO" },
] as const;

/** Nepali and English labels live in the dictionary, keyed by enum value. */
const PAYOUT_METHODS = [{ value: "BANK" }, { value: "ESEWA" }, { value: "KHALTI" }] as const;

export function OnboardingForm({ profile }: { profile: WorkerOnboardingView }) {
  const t = useDict();
  const router = useRouter();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [payoutMethod, setPayoutMethod] = useState(profile.payoutMethod ?? "BANK");
  const [accountName, setAccountName] = useState(profile.payoutAccountName ?? "");
  const [accountNo, setAccountNo] = useState("");
  const [kind, setKind] = useState<(typeof DOCUMENT_KINDS)[number]["value"]>("CITIZENSHIP");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [showAccountNo, setShowAccountNo] = useState(false);

  const locked =
    profile.state === "UNDER_REVIEW" || profile.state === "VERIFIED" || profile.state === "SUSPENDED";

  async function saveDetails() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const result = await patchJson<{ updated: boolean }>("/api/v1/worker/profile", {
        displayName: displayName.trim(),
        payoutMethod,
        payoutAccountName: accountName.trim(),
        ...(accountNo.trim() ? { payoutAccountNo: accountNo.trim() } : {}),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setSaved(true);
      setAccountNo("");
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const ticket = await postJson<{ documentId: string; uploadUrl: string }>(
        "/api/v1/worker/documents",
        { kind, contentType: file.type, sizeBytes: file.size },
      );
      if (!ticket.ok) {
        setError(ticket.message);
        return;
      }
      const upload = await fetch(ticket.data.uploadUrl, {
        method: "PUT",
        headers: { "content-type": file.type },
        body: file,
      });
      if (!upload.ok) {
        setError(t.worker.uploadFailed);
        return;
      }
      router.refresh();
    } catch {
      setError(t.worker.uploadFailed);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const result = await postJson<{ submitted: boolean }>("/api/v1/worker/verification/submit", {});
      if (!result.ok) {
        setError(result.message);
        return;
      }
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-heading text-ink">{t.worker.profileTitle}</h2>
          <Badge tone={profile.state === "VERIFIED" ? "success" : profile.state === "REJECTED" ? "accent" : "info"}>
            {t.worker.stateLabels[profile.state]}
          </Badge>
        </div>
        <p className="text-body-sm text-ink-2">{t.worker.profileIntro}</p>
        {profile.services.length > 0 ? (
          <p className="text-body-sm text-ink-2">{profile.services.join(" · ")}</p>
        ) : null}
      </Card>

      {profile.state === "VERIFIED" ? (
        <Card className="border-success bg-success-100">
          <p className="text-body-sm text-ink">{t.worker.approved}</p>
        </Card>
      ) : null}

      {profile.state === "REJECTED" ? (
        <Card className="border-brick-300 bg-brick-100">
          <p className="text-body-sm text-ink">{t.worker.rejected}</p>
          <p className="mt-1 text-body-sm text-ink-2">{t.worker.rejectedDocsNote}</p>
          {profile.reviewNote ? (
            <p className="mt-1 text-body-sm text-ink-2">
              {t.worker.reviewNote}: {profile.reviewNote}
            </p>
          ) : null}
        </Card>
      ) : null}

      {profile.state === "UNDER_REVIEW" ? (
        <Card className="border-line bg-surface-2">
          <p className="text-body-sm text-ink">{t.worker.submitted}</p>
        </Card>
      ) : null}

      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{t.worker.detailsTitle}</h2>
        <label className="flex flex-col gap-1">
          <span className="text-body-sm font-medium text-ink">{t.worker.displayName}</span>
          <input
            value={displayName}
            maxLength={40}
            disabled={locked}
            onChange={(event) => setDisplayName(event.target.value)}
            className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>

        <h3 className="pt-2 text-body font-medium text-ink">{t.worker.payoutTitle}</h3>
        <label className="flex flex-col gap-1">
          <span className="text-body-sm text-ink-2">{t.worker.payoutMethod}</span>
          <select
            value={payoutMethod}
            disabled={locked}
            onChange={(event) => setPayoutMethod(event.target.value)}
            className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          >
            {PAYOUT_METHODS.map((method) => (
              <option key={method.value} value={method.value}>
                {t.worker.payoutLabels[method.value]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-body-sm text-ink-2">{t.worker.payoutAccountName}</span>
          <input
            value={accountName}
            disabled={locked}
            onChange={(event) => setAccountName(event.target.value)}
            className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-body-sm text-ink-2">
            {t.worker.payoutAccountNo}
            {profile.payoutAccountNoMasked ? ` · ${profile.payoutAccountNoMasked}` : ""}
          </span>
          <input
            type={showAccountNo ? "text" : "password"}
            autoComplete="off"
            value={accountNo}
            inputMode="numeric"
            placeholder={profile.payoutAccountNoMasked ?? ""}
            disabled={locked}
            onChange={(event) => setAccountNo(event.target.value)}
            className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          />
          <button type="button" aria-pressed={showAccountNo} onClick={() => setShowAccountNo((v) => !v)} className="min-h-11 self-start text-body-sm text-ink-2 underline underline-offset-4">
            {showAccountNo ? "Hide" : "Show"}
          </button>
        </label>

        {error ? (
          <p role="alert" className="text-body-sm text-danger">
            {error}
          </p>
        ) : null}
        {saved ? <p className="text-body-sm text-success">{t.worker.saved}</p> : null}

        <Button size="sm" disabled={busy || locked || displayName.trim().length < 2} onClick={() => void saveDetails()}>
          {t.worker.saveDetails}
        </Button>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-heading text-ink">{t.worker.documentsTitle}</h2>
        <p className="text-body-sm text-ink-2">{t.worker.documentsIntro}</p>

        <ul className="flex flex-col gap-2">
          {profile.documents.length === 0 ? (
            <li className="text-body-sm text-muted">{t.worker.noDocuments}</li>
          ) : (
            profile.documents.map((doc) => (
              <li key={doc.id} className="flex items-center justify-between gap-3 text-body-sm">
                <span className="flex items-center gap-2 text-ink">
                  {t.worker.documentLabels[doc.kind]}
                  <Badge tone={doc.status === "VERIFIED" ? "success" : doc.status === "REJECTED" ? "accent" : "neutral"}>
                    {doc.status}
                  </Badge>
                </span>
                {doc.url ? (
                  <a href={doc.url} target="_blank" rel="noreferrer" className="min-h-11 text-ink-2 underline underline-offset-4">
                    {t.worker.openDocument}
                  </a>
                ) : null}
              </li>
            ))
          )}
        </ul>

        <label className="flex flex-col gap-1">
          <span className="text-body-sm text-ink-2">{t.worker.documentKind}</span>
          <select
            value={kind}
            disabled={locked}
            onChange={(event) => setKind(event.target.value as typeof kind)}
            className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
          >
            {DOCUMENT_KINDS.map((option) => (
              <option key={option.value} value={option.value}>
                {t.worker.documentLabels[option.value]}
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-control border border-dashed border-control-line px-4 text-body-sm text-ink-2 focus-within:ring-2 focus-within:ring-brand-700 focus-within:ring-offset-1">
          {busy ? t.worker.uploading : t.worker.chooseFile}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            disabled={locked || busy}
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
              event.target.value = "";
            }}
          />
        </label>
      </Card>

      <Card className="flex flex-col gap-2">
        <h2 className="font-display text-heading text-ink">{t.worker.submitTitle}</h2>
        <p className="text-body-sm text-ink-2">{t.worker.submitBody}</p>
        <Button
          size="sm"
          disabled={!profile.canSubmit || busy}
          onClick={() => void submit()}
        >
          {t.worker.submit}
        </Button>
      </Card>
    </div>
  );
}
