"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MessageThread } from "@/components/booking/message-thread";
import { PartsList } from "@/components/booking/parts-list";
import { PartRequestForm } from "@/components/booking/part-request-form";
import { RequestReviewButton } from "@/components/worker/request-review-button";
import { RescheduleForm } from "@/components/booking/reschedule-form";
import { BookingPhotoUpload } from "@/components/worker/booking-photo-upload";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";
import { formatNpr } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";
import type { WorkerJobView } from "@/features/worker/jobs";
import { STATUS_LABEL_KEYS } from "@/features/booking/state";
import { directionsUrl } from "@/lib/maps";
import { normalizePhone } from "@/features/auth/phone";

export function WorkerJobCard({
  job,
  offer,
  cityName,
}: {
  job: WorkerJobView;
  offer?: boolean;
  cityName: string;
}) {
  const t = useDict();
  const ACTION_COPY = {
    en_route: t.worker.enRoute,
    start: t.worker.start,
    finish: t.worker.finish,
  } as const;
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [code, setCode] = useState("");
  const [codeRequested, setCodeRequested] = useState(false);
  const [acceptArmed, setAcceptArmed] = useState(false);
  const armTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(armTimer.current), []);

  function armOrAccept() {
    if (!acceptArmed) {
      setAcceptArmed(true);
      window.clearTimeout(armTimer.current);
      armTimer.current = window.setTimeout(() => setAcceptArmed(false), 5_000);
      return;
    }
    setAcceptArmed(false);
    window.clearTimeout(armTimer.current);
    void accept();
  }

  const telHref = (() => {
    const raw = job.customerPhone ?? "";
    const local = normalizePhone(raw);
    if (local) return `tel:+977${local}`;
    const digits = raw.replace(/\D/g, "");
    return `tel:${raw.trim().startsWith("+") ? `+${digits}` : digits}`;
  })();

  async function accept() {
    if (!job.offerId) return;
    setPending(true);
    setError(null);
    try {
      const result = await postJson<{ bookingId: string }>(
        `/api/v1/worker/offers/${job.offerId}/accept`,
        {},
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      router.refresh();
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setPending(false);
    }
  }

  async function decline() {
    if (!job.offerId) return;
    setPending(true);
    setError(null);
    const result = await postJson<{ declined: boolean }>(
      `/api/v1/worker/offers/${job.offerId}/decline`,
      { reason: reason.trim() },
    );
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  async function advance(action: "en_route" | "start" | "finish") {
    setPending(true);
    setError(null);
    const result = await postJson<{ updated: boolean }>(`/api/v1/worker/jobs/${job.id}/status`, {
      action,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  async function complete() {
    setPending(true);
    setError(null);
    const result = await postJson<{ completed: boolean }>(`/api/v1/worker/jobs/${job.id}/complete`, {
      code: code.trim(),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  async function requestCode() {
    setPending(true);
    setError(null);
    const result = await postJson<{ requested: boolean }>(
      `/api/v1/worker/jobs/${job.id}/completion-code`,
      {},
    );
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setCodeRequested(true);
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="mono-label">{job.bookingNo}</p>
          <h2 className="font-display text-heading text-ink">{job.serviceName}</h2>
        </div>
        <Badge tone={offer ? "accent" : "info"}>
          {offer
            ? t.worker.offerBadge
            : t.booking.status[STATUS_LABEL_KEYS[job.status] as keyof typeof t.booking.status]}
        </Badge>
      </div>

      <div className="flex flex-col gap-1 text-body-sm text-ink-2">
        <span>{formatSlotRange(new Date(job.slotStart), new Date(job.slotEnd))}</span>
        <span>{job.addressText ?? `Ward ${job.ward}`}</span>
        {job.addressText && !offer ? (
          <a
            href={directionsUrl(job.addressText, cityName)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 w-fit items-center text-body-sm font-medium text-brand-700 underline underline-offset-4"
          >
            {t.booking.directions}
          </a>
        ) : null}
        {job.customerNote ? <span>{job.customerNote}</span> : null}
        {job.company ? (
          <span className="rounded-control bg-surface-2 p-2 text-ink">
            {job.company.name} ·{" "}
            {job.company.billingMode === "MONTHLY"
              ? t.booking.companyWorkerMonthly
              : t.booking.companyWorkerCash}
          </span>
        ) : null}
        {job.customerPhone ? (
          <a href={telHref} className="inline-flex min-h-11 items-center underline underline-offset-4">
            {job.customerPhone}
          </a>
        ) : null}
      </div>

      <dl className="grid grid-cols-3 gap-2 rounded-control bg-surface-2 p-3">
        <div className="flex flex-col">
          <dt className="text-caption text-muted">{t.worker.grossLabel}</dt>
          <dd className="font-mono tabular text-body-sm text-ink">{formatNpr(job.estimatePaisa)}</dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-caption text-muted">{t.worker.commissionLabel}</dt>
          <dd className="font-mono tabular text-body-sm text-ink">−{formatNpr(job.commissionPaisa)}</dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-caption text-muted">{t.worker.payoutLabel}</dt>
          <dd className="font-mono tabular text-body-sm font-semibold text-ink">
            {formatNpr(job.payoutPaisa)}
          </dd>
        </div>
      </dl>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}

      {offer ? (
        declining ? (
          <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-body-sm font-medium text-ink">{t.worker.declineReason}</span>
              <textarea
                rows={2}
                value={reason}
                maxLength={200}
                onChange={(event) => setReason(event.target.value)}
                className="rounded-control border border-control-line bg-surface p-2 text-body-sm text-ink"
              />
            </label>
            <div className="flex gap-2">
              <Button
                variant="danger"
                size="sm"
                disabled={pending || reason.trim().length < 3}
                onClick={() => void decline()}
              >
                {t.worker.decline}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setDeclining(false)}>
                {t.booking.back}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button size="sm" disabled={pending} onClick={() => armOrAccept()}>
              {acceptArmed
                ? `${job.serviceName} \u00b7 ${formatNpr(job.estimatePaisa)} \u2014 Tap again to confirm`
                : t.worker.accept}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setDeclining(true)}>
              {t.worker.decline}
            </Button>
          </div>
        )
      ) : job.nextAction && job.nextAction !== "accept" && job.nextAction !== "complete" ? (
        <Button
          size="sm"
          disabled={pending}
          onClick={() => void advance(job.nextAction as "en_route" | "start" | "finish")}
        >
          {ACTION_COPY[job.nextAction as keyof typeof ACTION_COPY]}
        </Button>
      ) : null}

      {!offer && job.status === "CONFIRMED" ? (
        <div className="border-t border-line pt-3">
          <RescheduleForm bookingId={job.id} serviceSlug={job.serviceSlug} />
        </div>
      ) : null}

      {!offer && ["CONFIRMED", "EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION"].includes(job.status) ? (
        <BookingPhotoUpload bookingId={job.id} />
      ) : null}

      {!offer && ["CONFIRMED", "EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION"].includes(job.status) ? (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <PartsList bookingId={job.id} parts={job.parts} canDecide={false} />
          <PartRequestForm bookingId={job.id} />
        </div>
      ) : null}

      {!offer && job.nextAction ? (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <h3 className="text-body font-medium text-ink">{t.booking.messagesTitle}</h3>
          <MessageThread
            bookingId={job.id}
            summary={{
              title: t.worker.payoutLabel,
              lines: [formatNpr(job.payoutPaisa)],
              href: { path: "/worker/earnings", label: t.worker.navEarnings },
            }}
          />
        </div>
      ) : null}

      {!offer && job.canRequestReview ? (
        <div className="border-t border-line pt-3">
          <RequestReviewButton bookingId={job.id} />
        </div>
      ) : null}

      {job.nextAction === "complete" ? (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <h3 className="text-body font-medium text-ink">{t.worker.completeTitle}</h3>
          <p className="text-body-sm text-ink-2">{t.worker.codeHint}</p>
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => void requestCode()}>
            {codeRequested ? t.worker.codeRequestAgain : t.worker.codeRequest}
          </Button>
          {codeRequested ? (
            <p role="status" className="text-body-sm text-success">
              {t.worker.codeSentToApp}
            </p>
          ) : null}
          <label className="flex flex-col gap-1">
            <span className="text-body-sm text-ink-2">{t.worker.codeLabel}</span>
            <input
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              className="min-h-12 rounded-control border border-control-line bg-surface px-3 font-mono text-body tracking-[0.3em] text-ink"
            />
          </label>
          <Button size="sm" disabled={pending || code.length !== 6} onClick={() => void complete()}>
            {t.worker.complete}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
