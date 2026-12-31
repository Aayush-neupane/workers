"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AddressView } from "@/features/auth/addresses";
import { Badge } from "@/components/ui/badge";
import { PreferredProPicker } from "@/components/booking/preferred-pro-picker";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { getJson } from "@/lib/client-api";
import { formatNpr, formatDuration } from "@/lib/money";
import { isSameDaySlot, sameDaySurchargePaisa } from "@/features/booking/urgency";
import { formatDay } from "@/lib/time";
import { discountForPoints, REDEEM_POINTS } from "@/features/rewards/rules";

type Slot = {
  start: string;
  end: string;
  date: string;
  label: string;
  available: boolean;
  reason?: string;
};

type SlotsResponse = { date: string; dates: string[]; slots: Slot[] };

type CreatedResponse = {
  booking: { id: string; bookingNo: string; status: string };
};

type ServiceProps = {
  slug: string;
  name: string;
  basePricePaisa: number;
  durationMinutes: number;
  categoryName: string;
};

type CompanyOption = { companyId: string; name: string; billingMode: "CASH" | "MONTHLY" };

export function BookingFlow({
  service,
  addresses,
  defaultDate,
  initialDates,
  initialSlots,
  rewardBalance,
  initialPro,
  companies,
  onlinePayments = false,
}: {
  service: ServiceProps;
  addresses: AddressView[];
  defaultDate: string;
  initialDates: string[];
  initialSlots: Slot[];
  rewardBalance: number;
  initialPro?: { workerId: string; name: string; ratingAvg: number | null } | null;
  companies?: CompanyOption[];
  onlinePayments?: boolean;
}) {
  const t = useDict();
  const STEPS = [t.booking.stepService, t.booking.stepSchedule, t.booking.stepReview] as const;
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(defaultDate);
  const [dates, setDates] = useState<string[]>(initialDates);
  const [slots, setSlots] = useState<Slot[]>(initialSlots);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotStart, setSlotStart] = useState<string | null>(null);
  const [addressId, setAddressId] = useState<string | null>(
    addresses.find((address) => address.isDefault)?.id ?? addresses[0]?.id ?? null,
  );
  const [note, setNote] = useState("");
  const [preferredWorkerId, setPreferredWorkerId] = useState<string | null>(
    initialPro?.workerId ?? null,
  );
  const [companyId, setCompanyId] = useState<string>("");
  const [coupon, setCoupon] = useState("");
  const [useRewards, setUseRewards] = useState(false);
  const [wantsSameDay, setWantsSameDay] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "ESEWA" | "KHALTI">("CASH");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedResponse | null>(null);

  // A stable key per attempt: a double tap replays instead of double booking.
  // Rotates when the core payload fingerprint changes and after success.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const idempotencyFingerprint = useRef<string | null>(null);
  const beaconSlotRef = useRef<string | null>(null);
  const slotRequest = useRef(0);

  async function changeDate(day: string) {
    const request = ++slotRequest.current;
    setLoadingSlots(true);
    setSlotStart(null);
    setDate(day);

    const result = await getJson<SlotsResponse>(`/api/v1/services/${service.slug}/slots?date=${day}`);
    // Fast taps can resolve out of order; only the latest day may paint.
    if (request !== slotRequest.current) return;
    setLoadingSlots(false);
    if (!result.ok) {
      setSlots([]);
      return;
    }
    setDates(result.data.dates);
    setSlots(result.data.slots);
  }

  const selectedSlot = useMemo(
    () => slots.find((slot) => slot.start === slotStart) ?? null,
    [slots, slotStart],
  );
  const selectedAddress = addresses.find((address) => address.id === addressId) ?? null;
  const rewardsAvailable = rewardBalance >= REDEEM_POINTS;
  const sameDayAvailable = selectedSlot
    ? isSameDaySlot(new Date(selectedSlot.start), new Date())
    : false;
  const sameDay = wantsSameDay && sameDayAvailable;
  const surchargePaisa = sameDay ? sameDaySurchargePaisa(service.basePricePaisa) : 0;
  const selectedCompany = (companies ?? []).find((row) => row.companyId === companyId) ?? null;
  const discountPaisa = useRewards
    ? discountForPoints(rewardBalance, service.basePricePaisa + surchargePaisa)
    : 0;
  const totalPaisa = Math.max(0, service.basePricePaisa + surchargePaisa - discountPaisa);

  const canContinue = step === 1 || (step === 2 && Boolean(selectedSlot) && Boolean(selectedAddress));

  // Abandoned-checkout beacon: slot picked but not booked. Silent by design.
  // Deduped by slotStart value so re-renders do not re-fire it.
  useEffect(() => {
    if (!selectedSlot) return;
    if (beaconSlotRef.current === selectedSlot.start) return;
    beaconSlotRef.current = selectedSlot.start;
    void fetch("/api/v1/booking-drafts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ serviceSlug: service.slug, slotStart: selectedSlot.start }),
    }).catch(() => {});
  }, [selectedSlot, service.slug]);

  async function submit() {
    if (!selectedSlot || !selectedAddress) return;
    setPending(true);
    setError(null);

    const fingerprint = JSON.stringify({
      serviceSlug: service.slug,
      addressId: selectedAddress.id,
      slotStart: selectedSlot.start,
      urgency: sameDay ? "SAME_DAY" : "STANDARD",
      companyId: companyId || "",
      note: note.trim(),
      useRewards,
      couponCode: coupon.trim().toUpperCase(),
      requestedWorkerId: preferredWorkerId ?? "",
      paymentMethod,
    });
    let key = idempotencyKey;
    if (idempotencyFingerprint.current !== fingerprint) {
      key = crypto.randomUUID();
      idempotencyFingerprint.current = fingerprint;
      setIdempotencyKey(key);
    }

    try {
      const response = await fetch("/api/v1/bookings", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": key },
        body: JSON.stringify({
          serviceSlug: service.slug,
          addressId: selectedAddress.id,
          slotStart: selectedSlot.start,
          urgency: sameDay ? "SAME_DAY" : "STANDARD",
          companyId: companyId || undefined,
          customerNote: note.trim() || undefined,
          paymentMethod,
          useRewards,
          couponCode: coupon.trim() || undefined,
          requestedWorkerId: preferredWorkerId ?? undefined,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          (payload as { error?: { message?: string } })?.error?.message ?? t.auth.errorGeneric;
        setError(message);
        return;
      }

      setCreated((payload as { data: CreatedResponse }).data);
      setIdempotencyKey(crypto.randomUUID());
      idempotencyFingerprint.current = null;
    } catch {
      setError(t.auth.errorGeneric);
    } finally {
      setPending(false);
    }
  }

  if (created) {
    return (
      <div className="flex flex-col gap-5">
        <Card className="flex flex-col gap-3">
          <Badge tone="success">{t.booking.successTitle}</Badge>
          <h2 className="font-display text-heading text-ink">
            {created.booking.bookingNo}
          </h2>
          <p className="text-body-sm text-ink-2">{t.booking.successBody}</p>
        </Card>

        <Card className="flex flex-col gap-2 border-brick-300 bg-brick-100">
          <p className="mono-label">{t.booking.codeTitle}</p>
          <p className="text-body-sm text-ink-2">{t.booking.codeInBooking}</p>
        </Card>

        <div className="flex flex-col gap-3">
          <Link href={`/bookings/${created.booking.id}`} className={buttonClasses("primary")}>
            {t.booking.viewBooking}
          </Link>
          <Link href="/services" className={buttonClasses("secondary")}>
            {t.booking.bookAnother}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ol aria-label={t.booking.stepperLabel} className="flex items-center gap-2">
        {STEPS.map((label, index) => {
          const number = index + 1;
          const active = step === number;
          const done = step > number;
          return (
            <li key={label} aria-current={active ? "step" : undefined} className="flex flex-1 items-center gap-2">
              <span
                aria-hidden="true"
                className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-caption font-semibold ${
                  active || done ? "border-brand-700 bg-brand-700 text-white" : "border-line text-muted"
                }`}
              >
                {number}
              </span>
              <span className={`text-caption ${active ? "font-semibold text-ink" : "text-muted"}`}>
                {label}
              </span>
              {number < STEPS.length ? <span aria-hidden="true" className="h-px flex-1 bg-line" /> : null}
            </li>
          );
        })}
      </ol>

      {step === 1 ? (
        <Card className="flex flex-col gap-3">
          <p className="mono-label">{service.categoryName}</p>
          <h2 className="font-display text-heading text-ink">{service.name}</h2>
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono tabular text-price text-ink">{formatNpr(service.basePricePaisa)}</span>
            <Badge>
              {t.service.duration} {formatDuration(service.durationMinutes)}
            </Badge>
            <Badge tone="info">
              {paymentMethod === "ESEWA"
                ? t.booking.paymentEsewa
                : paymentMethod === "KHALTI"
                  ? t.booking.paymentKhalti
                  : t.booking.paymentCash}
            </Badge>
          </div>
          <Link
            href={`/services/${service.slug}`}
            className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4"
          >
            {t.booking.changeService}
          </Link>
        </Card>
      ) : null}

      {step === 2 ? (
        <>
          <Card className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-heading text-ink">{t.booking.scheduleTitle}</h2>
              <p className="text-body-sm text-ink-2">{t.booking.scheduleNote}</p>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-body-sm font-medium text-ink">{t.booking.dateLabel}</span>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {(dates.length > 0 ? dates : [date]).map((day) => {
                  const active = day === date;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => void changeDate(day)}
                      aria-pressed={active}
                      className={`min-h-12 shrink-0 rounded-control border px-3 text-body-sm ${
                        active
                          ? "border-brand-700 bg-brand-700 text-white"
                          : "border-control-line bg-surface text-ink"
                      }`}
                    >
                      {formatDay(day)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-body-sm font-medium text-ink">{t.booking.slotLabel}</span>
              {loadingSlots ? (
                <p className="text-body-sm text-muted">{t.booking.slotsLoading}</p>
              ) : slots.every((slot) => !slot.available) ? (
                <p className="text-body-sm text-ink-2">{t.booking.noSlots}</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {slots.map((slot) => {
                    const active = slot.start === slotStart;
                    return (
                      <div key={slot.start} className="flex flex-col gap-1">
                        <button
                          type="button"
                          disabled={!slot.available}
                          aria-pressed={active}
                          onClick={() => setSlotStart(slot.start)}
                          className={`min-h-12 rounded-control border px-3 text-body-sm ${
                            active
                              ? "border-brand-700 bg-brand-700 text-white"
                              : slot.available
                                ? "border-control-line bg-surface text-ink"
                                : "border-line bg-surface-2 text-muted"
                          }`}
                        >
                          {slot.label}
                        </button>
                        {!slot.available && slot.reason ? (
                          <span className="text-caption text-muted">{slot.reason}</span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {sameDayAvailable ? (
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-control border border-line bg-surface-2 p-3">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5"
                  checked={wantsSameDay}
                  onChange={(event) => setWantsSameDay(event.target.checked)}
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-body-sm font-medium text-ink">{t.booking.urgencyLabel}</span>
                  <span className="text-caption text-muted">{t.booking.urgencyBody}</span>
                </span>
              </label>
            ) : null}
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-heading text-ink">{t.booking.addressTitle}</h2>
            {addresses.length === 0 ? (
              <>
                <p className="text-body-sm text-ink-2">{t.booking.noAddresses}</p>
                <Link href="/account" className={buttonClasses("secondary", "sm")}>
                  {t.booking.addAddress}
                </Link>
              </>
            ) : (
              <div className="flex flex-col gap-2">
                {addresses.map((address) => {
                  const active = address.id === addressId;
                  return (
                    <label
                      key={address.id}
                      className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-control border p-3 ${
                        active ? "border-brand-700 bg-brand-50" : "border-line bg-surface"
                      }`}
                    >
                      <input
                        type="radio"
                        name="address"
                        className="mt-1 size-5"
                        checked={active}
                        onChange={() => setAddressId(address.id)}
                      />
                      <span className="flex flex-col gap-0.5">
                        <span className="text-body-sm font-medium text-ink">
                          {address.label}
                          {address.isDefault ? " · default" : ""}
                        </span>
                        <span className="text-body-sm text-ink-2">
                          {[address.street, address.landmark, `Ward ${address.ward}`]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      </span>
                    </label>
                  );
                })}
                <Link href="/account" className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4">
                  {t.booking.addAddress}
                </Link>
              </div>
            )}
          </Card>
        </>
      ) : null}

      {step === 3 && selectedSlot && selectedAddress ? (
        <>
          <Card className="flex flex-col gap-4">
            <h2 className="font-display text-heading text-ink">{t.booking.reviewTitle}</h2>

            <dl className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-4">
                <dt className="text-body-sm text-ink-2">{t.booking.stepService}</dt>
                <dd className="text-right text-body-sm font-medium text-ink">{service.name}</dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-body-sm text-ink-2">{t.booking.slotLabelFull}</dt>
                <dd className="text-right text-body-sm font-medium text-ink">
                  {formatDay(selectedSlot.date, "long")}
                  <br />
                  {selectedSlot.label}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-body-sm text-ink-2">{t.booking.addressTitle}</dt>
                <dd className="max-w-[60%] text-right text-body-sm font-medium text-ink">
                  {selectedAddress.label}
                  <br />
                  {[selectedAddress.street, `Ward ${selectedAddress.ward}`].join(", ")}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-body-sm text-ink-2">{t.booking.paymentLabel}</dt>
                <dd className="text-right text-body-sm font-medium text-ink">
                  {paymentMethod === "ESEWA"
                    ? t.booking.paymentEsewa
                    : paymentMethod === "KHALTI"
                      ? t.booking.paymentKhalti
                      : t.booking.paymentCash}
                </dd>
              </div>
              {onlinePayments ? (
                <fieldset className="flex flex-col gap-2 border-t border-line pt-4">
                  <legend className="text-body-sm font-medium text-ink">
                    {t.booking.paymentLabel}
                  </legend>
                  {(
                    [
                      ["CASH", t.booking.paymentCash],
                      ["ESEWA", t.booking.paymentEsewa],
                      ["KHALTI", t.booking.paymentKhalti],
                    ] as const
                  ).map(([value, label]) => (
                    <label
                      key={value}
                      className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-control border px-3 ${
                        paymentMethod === value
                          ? "border-brand-700 bg-surface"
                          : "border-line bg-surface"
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={value}
                        className="size-5"
                        checked={paymentMethod === value}
                        onChange={() => setPaymentMethod(value)}
                      />
                      <span className="text-body-sm text-ink">{label}</span>
                    </label>
                  ))}
                </fieldset>
              ) : null}
              {surchargePaisa > 0 ? (
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-body-sm text-ink-2">{t.booking.urgencySurcharge}</dt>
                  <dd className="text-right text-body-sm font-medium text-ink">
                    +{formatNpr(surchargePaisa)}
                  </dd>
                </div>
              ) : null}
              {rewardsAvailable ? (
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-line bg-surface-2 p-3">
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={useRewards}
                    onChange={(event) => setUseRewards(event.target.checked)}
                  />
                  <span className="text-body-sm text-ink">{t.booking.useRewards}</span>
                </label>
              ) : null}
              {discountPaisa > 0 ? (
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-body-sm text-ink-2">{t.booking.rewardsDiscount}</dt>
                  <dd className="text-right text-body-sm font-medium text-success">
                    −{formatNpr(discountPaisa)}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-start justify-between gap-4 border-t border-line pt-3">
                <dt className="text-body font-medium text-ink">{t.booking.totalLabel}</dt>
                <dd className="font-mono tabular text-price text-ink">{formatNpr(totalPaisa)}</dd>
              </div>
            </dl>

            <PreferredProPicker
              serviceSlug={service.slug}
              value={preferredWorkerId}
              onChange={setPreferredWorkerId}
              initialPro={initialPro}
            />

            {companies && companies.length > 0 ? (
              <label className="flex flex-col gap-1">
                <span className="text-body-sm font-medium text-ink">{t.booking.companyLabel}</span>
                <select
                  value={companyId}
                  onChange={(event) => setCompanyId(event.target.value)}
                  className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body text-ink"
                >
                  <option value="">{t.booking.companyNone}</option>
                  {companies.map((company) => (
                    <option key={company.companyId} value={company.companyId}>
                      {company.name}
                    </option>
                  ))}
                </select>
                {selectedCompany ? (
                  <span className="text-caption text-muted">
                    {selectedCompany.billingMode === "MONTHLY"
                      ? t.booking.companyMonthlyNote
                      : t.booking.companyCashNote}
                  </span>
                ) : null}
              </label>
            ) : null}

            <label className="flex flex-col gap-1">
              <span className="text-body-sm font-medium text-ink">{t.booking.couponLabel}</span>
              <input
                value={coupon}
                onChange={(event) =>
                  setCoupon(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                }
                maxLength={12}
                placeholder={t.booking.couponPlaceholder}
                className="min-h-11 rounded-control border border-control-line bg-surface px-3 font-mono text-body tracking-[0.1em] text-ink"
              />
              <span className="text-caption text-muted">{t.booking.couponHint}</span>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-body-sm font-medium text-ink">{t.booking.noteLabel}</span>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={300}
                rows={3}
                placeholder={t.booking.notePlaceholder}
                className="rounded-control border border-control-line bg-surface p-3 text-body text-ink"
              />
            </label>

            <p className="text-caption text-ink-2">{t.booking.termsNote}</p>
          </Card>

          {error ? (
            <p role="alert" className="text-body-sm text-danger">
              {error}
            </p>
          ) : null}
        </>
      ) : null}

      {/* Room to scroll the last field clear of the pinned checkout bar. */}
      <div aria-hidden="true" className="h-16" />

      <div className="sticky bottom-[calc(var(--layout-bottom-nav-height)+env(safe-area-inset-bottom)+0.75rem)] z-30 flex items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-raised md:bottom-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <div className="flex flex-col">
          <span className="text-caption text-muted">{t.booking.totalLabel} (estimate)</span>
          <span className="font-mono tabular text-body font-semibold text-ink">
            {formatNpr(totalPaisa)}
          </span>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {step > 1 ? (
            <Button variant="secondary" size="sm" onClick={() => setStep(step - 1)} disabled={pending}>
              {t.booking.back}
            </Button>
          ) : null}

          {step < 3 ? (
            <Button
              size="sm"
              disabled={!canContinue}
              onClick={() => setStep(step + 1)}
              className="min-w-[7rem]"
            >
              {t.booking.continue}
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={pending || !selectedSlot || !selectedAddress}
              onClick={() => void submit()}
              className="min-w-[9rem]"
            >
              {pending ? t.booking.submitting : t.booking.submit}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
