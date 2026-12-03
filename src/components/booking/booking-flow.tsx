"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { AddressView } from "@/features/auth/addresses";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { en } from "@/i18n/en";
import { getJson } from "@/lib/client-api";
import { formatNpr, formatDuration } from "@/lib/money";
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
  completionCode: string;
};

type ServiceProps = {
  slug: string;
  name: string;
  basePricePaisa: number;
  durationMinutes: number;
  categoryName: string;
};

const STEPS = [en.booking.stepService, en.booking.stepSchedule, en.booking.stepReview] as const;

export function BookingFlow({
  service,
  addresses,
  defaultDate,
  initialDates,
  initialSlots,
  rewardBalance,
}: {
  service: ServiceProps;
  addresses: AddressView[];
  defaultDate: string;
  initialDates: string[];
  initialSlots: Slot[];
  rewardBalance: number;
}) {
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
  const [useRewards, setUseRewards] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedResponse | null>(null);

  // A stable key per attempt: a double tap replays instead of double booking.
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  async function changeDate(day: string) {
    setLoadingSlots(true);
    setSlotStart(null);
    setDate(day);

    const result = await getJson<SlotsResponse>(`/api/v1/services/${service.slug}/slots?date=${day}`);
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
  const discountPaisa = useRewards ? discountForPoints(rewardBalance, service.basePricePaisa) : 0;
  const totalPaisa = Math.max(0, service.basePricePaisa - discountPaisa);

  const canContinue = step === 1 || (step === 2 && Boolean(selectedSlot) && Boolean(selectedAddress));

  async function submit() {
    if (!selectedSlot || !selectedAddress) return;
    setPending(true);
    setError(null);

    const response = await fetch("/api/v1/bookings", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify({
        serviceSlug: service.slug,
        addressId: selectedAddress.id,
        slotStart: selectedSlot.start,
        customerNote: note.trim() || undefined,
        paymentMethod: "CASH",
        useRewards,
      }),
    });
    const payload: unknown = await response.json().catch(() => null);
    setPending(false);

    if (!response.ok) {
      const message =
        (payload as { error?: { message?: string } })?.error?.message ?? en.auth.errorGeneric;
      setError(message);
      return;
    }

    setCreated((payload as { data: CreatedResponse }).data);
  }

  if (created) {
    return (
      <div className="flex flex-col gap-5">
        <Card className="flex flex-col gap-3">
          <Badge tone="success">{en.booking.successTitle}</Badge>
          <h2 className="font-display text-heading text-ink">
            {created.booking.bookingNo}
          </h2>
          <p className="text-body-sm text-ink-2">{en.booking.successBody}</p>
        </Card>

        <Card className="flex flex-col gap-2 border-brick-300 bg-brick-100">
          <p className="mono-label">{en.booking.codeTitle}</p>
          <p className="font-mono tabular text-[40px] leading-none tracking-[0.2em] text-ink">
            {created.completionCode}
          </p>
          <p className="text-body-sm text-ink-2">{en.booking.codeBody}</p>
        </Card>

        <div className="flex flex-col gap-3">
          <Link href={`/bookings/${created.booking.id}`} className={buttonClasses("primary")}>
            {en.booking.viewBooking}
          </Link>
          <Link href="/services" className={buttonClasses("secondary")}>
            {en.booking.bookAnother}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ol aria-label={en.booking.stepperLabel} className="flex items-center gap-2">
        {STEPS.map((label, index) => {
          const number = index + 1;
          const active = step === number;
          const done = step > number;
          return (
            <li key={label} className="flex flex-1 items-center gap-2">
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
              {en.service.duration} {formatDuration(service.durationMinutes)}
            </Badge>
            <Badge tone="info">{en.booking.paymentCash}</Badge>
          </div>
          <Link
            href={`/services/${service.slug}`}
            className="min-h-11 text-body-sm text-ink-2 underline underline-offset-4"
          >
            {en.booking.changeService}
          </Link>
        </Card>
      ) : null}

      {step === 2 ? (
        <>
          <Card className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-heading text-ink">{en.booking.scheduleTitle}</h2>
              <p className="text-body-sm text-ink-2">{en.booking.scheduleNote}</p>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-body-sm font-medium text-ink">{en.booking.dateLabel}</span>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {(dates.length > 0 ? dates : [date]).map((day) => {
                  const active = day === date;
                  const closed = new Date(`${day}T00:00:00Z`).getUTCDay() === 0;
                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={closed}
                      onClick={() => void changeDate(day)}
                      aria-pressed={active}
                      className={`min-h-12 shrink-0 rounded-control border px-3 text-body-sm ${
                        active
                          ? "border-brand-700 bg-brand-700 text-white"
                          : closed
                            ? "border-line bg-surface-2 text-muted"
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
              <span className="text-body-sm font-medium text-ink">{en.booking.slotLabel}</span>
              {loadingSlots ? (
                <p className="text-body-sm text-muted">{en.booking.slotsLoading}</p>
              ) : slots.every((slot) => !slot.available) ? (
                <p className="text-body-sm text-ink-2">{en.booking.noSlots}</p>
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
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-heading text-ink">{en.booking.addressTitle}</h2>
            {addresses.length === 0 ? (
              <>
                <p className="text-body-sm text-ink-2">{en.booking.noAddresses}</p>
                <Link href="/account" className={buttonClasses("secondary", "sm")}>
                  {en.booking.addAddress}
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
                  {en.booking.addAddress}
                </Link>
              </div>
            )}
          </Card>
        </>
      ) : null}

      {step === 3 && selectedSlot && selectedAddress ? (
        <>
          <Card className="flex flex-col gap-4">
            <h2 className="font-display text-heading text-ink">{en.booking.reviewTitle}</h2>

            <dl className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-4">
                <dt className="text-body-sm text-ink-2">{en.booking.stepService}</dt>
                <dd className="text-right text-body-sm font-medium text-ink">{service.name}</dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-body-sm text-ink-2">{en.booking.slotLabelFull}</dt>
                <dd className="text-right text-body-sm font-medium text-ink">
                  {formatDay(selectedSlot.date, "long")}
                  <br />
                  {selectedSlot.label}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-body-sm text-ink-2">{en.booking.addressTitle}</dt>
                <dd className="max-w-[60%] text-right text-body-sm font-medium text-ink">
                  {selectedAddress.label}
                  <br />
                  {[selectedAddress.street, `Ward ${selectedAddress.ward}`].join(", ")}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="text-body-sm text-ink-2">{en.booking.paymentLabel}</dt>
                <dd className="text-right text-body-sm font-medium text-ink">{en.booking.paymentCash}</dd>
              </div>
              {rewardsAvailable ? (
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-line bg-surface-2 p-3">
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={useRewards}
                    onChange={(event) => setUseRewards(event.target.checked)}
                  />
                  <span className="text-body-sm text-ink">{en.booking.useRewards}</span>
                </label>
              ) : null}
              {discountPaisa > 0 ? (
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-body-sm text-ink-2">{en.booking.rewardsDiscount}</dt>
                  <dd className="text-right text-body-sm font-medium text-success">
                    −{formatNpr(discountPaisa)}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-start justify-between gap-4 border-t border-line pt-3">
                <dt className="text-body font-medium text-ink">{en.booking.totalLabel}</dt>
                <dd className="font-mono tabular text-price text-ink">{formatNpr(totalPaisa)}</dd>
              </div>
            </dl>

            <label className="flex flex-col gap-1">
              <span className="text-body-sm font-medium text-ink">{en.booking.noteLabel}</span>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={300}
                rows={3}
                placeholder={en.booking.notePlaceholder}
                className="rounded-control border border-control-line bg-surface p-3 text-body-sm text-ink"
              />
            </label>

            <p className="text-caption text-ink-2">{en.booking.termsNote}</p>
          </Card>

          {error ? (
            <p role="alert" className="text-body-sm text-danger">
              {error}
            </p>
          ) : null}
        </>
      ) : null}

      <div className="sticky bottom-[calc(var(--layout-bottom-nav-height)+env(safe-area-inset-bottom)+0.5rem)] z-30 flex items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-raised">
        <div className="flex flex-col">
          <span className="text-caption text-muted">{en.booking.totalLabel}</span>
          <span className="font-mono tabular text-body font-semibold text-ink">
            {formatNpr(totalPaisa)}
          </span>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {step > 1 ? (
            <Button variant="secondary" size="sm" onClick={() => setStep(step - 1)} disabled={pending}>
              {en.booking.back}
            </Button>
          ) : null}

          {step < 3 ? (
            <Button
              size="sm"
              disabled={!canContinue}
              onClick={() => setStep(step + 1)}
              className="min-w-[7rem]"
            >
              {en.booking.continue}
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={pending || !selectedSlot || !selectedAddress}
              onClick={() => void submit()}
              className="min-w-[9rem]"
            >
              {pending ? en.booking.submitting : en.booking.submit}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
