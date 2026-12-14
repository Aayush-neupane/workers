"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import type { DocumentView } from "@/features/worker/onboarding";

const KINDS = ["CITIZENSHIP", "PAN", "TRADE_CERTIFICATE", "PROFILE_PHOTO"] as const;

function label(value: string): string {
  const text = value.replaceAll("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function AdminDocumentManager({
  workerId,
  documents,
  canReview,
}: {
  workerId: string;
  documents: DocumentView[];
  canReview: boolean;
}) {
  const t = useDict();
  const router = useRouter();
  const [kind, setKind] = useState<(typeof KINDS)[number]>("CITIZENSHIP");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const kindId = useId();

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const ticket = await postJson<{ documentId: string; uploadUrl: string }>(
        `/api/v1/admin/workers/${workerId}/documents`,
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
        setError(t.admin.documentUploadFailed);
        return;
      }
      router.refresh();
    } catch {
      setError(t.admin.documentUploadFailed);
    } finally {
      setBusy(false);
    }
  }

  async function review(documentId: string, decision: "approve" | "reject") {
    setBusy(true);
    setError(null);
    try {
      const result = await postJson<{ reviewed: boolean }>(
        `/api/v1/admin/workers/${workerId}/documents/${documentId}/review`,
        { decision },
      );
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
    <div className="flex flex-col gap-3">
      {documents.length === 0 ? (
        <p className="text-body-sm text-muted">{t.worker.noDocuments}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {documents.map((document) => (
            <li key={document.id} className="flex flex-col gap-1 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {document.url ? (
                  <a
                    href={document.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center text-body-sm text-ink underline underline-offset-4"
                  >
                    {label(document.kind)}
                  </a>
                ) : (
                  <span className="text-body-sm text-muted">{label(document.kind)}</span>
                )}
                <Badge
                  tone={
                    document.status === "VERIFIED"
                      ? "success"
                      : document.status === "REJECTED"
                        ? "accent"
                        : "neutral"
                  }
                >
                  {label(document.status)}
                </Badge>
              </div>
              <p className="text-caption text-muted">
                {document.uploadedByName
                  ? `${t.admin.uploadedBy}: ${document.uploadedByName}`
                  : t.admin.uploadedByPro}
                {document.verifiedByName
                  ? ` · ${t.admin.verifiedBy}: ${document.verifiedByName}`
                  : ""}
              </p>
              {canReview && document.status !== "VERIFIED" ? (
                <div className="flex gap-2">
                  <Button size="sm" disabled={busy} onClick={() => void review(document.id, "approve")}>
                    {t.admin.approve}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={busy}
                    onClick={() => void review(document.id, "reject")}
                  >
                    {t.admin.reject}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {canReview ? (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <h3 className="text-body-sm font-medium text-ink">{t.admin.documentUpload}</h3>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={kindId} className="sr-only">{t.admin.documentUpload}</label>
            <select
              id={kindId}
              value={kind}
              onChange={(event) => setKind(event.target.value as (typeof KINDS)[number])}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
            >
              {KINDS.map((entry) => (
                <option key={entry} value={entry}>
                  {label(entry)}
                </option>
              ))}
            </select>
            <label className="inline-flex min-h-11 cursor-pointer items-center rounded-control border border-control-line bg-surface-2 px-4 text-body-sm font-medium text-ink focus-within:ring-2 focus-within:ring-brand-700 focus-within:ring-offset-1">
              {busy ? t.worker.uploading : t.admin.documentChoose}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="sr-only"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void upload(file);
                }}
              />
            </label>
          </div>
          <p className="text-caption text-muted">{t.admin.documentUploadHint}</p>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
