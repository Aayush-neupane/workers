"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AddressView } from "@/features/auth/addresses";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useDict } from "@/i18n/client";
import { getJson, postJson } from "@/lib/client-api";
import { formatDay } from "@/lib/time";

type Slot = {
  start: string;
  end: string;
  date: string;
  label: string;
  available: boolean;
  reason?: string;
};

type SlotsResponse = { date: string; dates: string[]; slots: Slot[] };

export function QuoteRequestForm({
  service,
  addresses,
  defaultDate,
  initialDates,
  initialSlots,
}: {
  service: { slug: string; name: string; categoryName: string };
  addresses: AddressView[];
  defaultDate: string;
  initialDates: string[];
  initialSlots: Slot[];
}) {
  const t = useDict();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(defaultDate);
  const [dates, setDates] = useState(initialDates);
  const [slots, setSlots] = useState(initialSlots);
  const [loading, setLoading] = useState(false);
  const [slotStart, setSlotStart] = useState<string | null>(null);
  const [addressId, setAddressId] = useState<string | null>(
    addresses.find((address) => address.isDefault)?.id ?? addresses[0]?.id ?? null,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const seqRef = useRef(0);

  async function changeDate(day: string) {
    const seq = ++seqRef.current;
    setLoading(true);
    setSlotStart(null);
    setDate(day);
    try {
      const result = await getJson<SlotsResponse>(`/api/v1/services/${service.slug}/slots?date=${day}`);
      if (seq !== seqRef.current) return;
      if (!result.ok) {
        setSlots([]);
        return;
      }
      setDates(result.data.dates);
      setSlots(result.data.slots);
    } catch {
      if (seq === seqRef.current) setSlots([]);
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }

  async function submit() {
    if (!slotStart || !addressId) return;
    setPending(true);
    setError(null);
    const result = await postJson<{ quoteId: string }>("/api/v1/quotes", {
      serviceSlug: service.slug,
      addressId,
      title: title.trim(),
      description: description.trim(),
      slotStart,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.push(`/quotes/${result.data.quoteId}`);
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-2">
        <p className="mono-label">{service.categoryName}</p>
        <h2 className="font-display text-heading text-ink">{service.name}</h2>
        <p className="text-body-sm text-ink-2">{t.quotes.formIntro}</p>
      </Card>

      <Card className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-body-sm font-medium text-ink">{t.quotes.titleLabel}</span>
          <input
            value={title}
            maxLength={100}
            placeholder={t.quotes.titlePlaceholder}
            onChange={(event) => setTitle(event.target.value)}
            className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-body-sm font-medium text-ink">{t.quotes.descriptionLabel}</span>
          <textarea
            value={description}
            rows={4}
            maxLength={1500}
            placeholder={t.quotes.descriptionPlaceholder}
            onChange={(event) => setDescription(event.target.value)}
            className="rounded-control border border-control-line bg-surface p-3 text-body-sm text-ink"
          />
        </label>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-heading text-ink">{t.quotes.slotTitle}</h2>
          <p className="text-body-sm text-ink-2">{t.booking.scheduleNote}</p>
        </div>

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

        {loading ? (
          <p className="text-body-sm text-muted">{t.booking.slotsLoading}</p>
        ) : slots.every((slot) => !slot.available) ? (
          <p className="text-body-sm text-ink-2">{t.booking.noSlots}</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {slots.map((slot) => (
              <button
                key={slot.start}
                type="button"
                disabled={!slot.available}
                aria-pressed={slot.start === slotStart}
                onClick={() => setSlotStart(slot.start)}
                className={`min-h-12 rounded-control border px-3 text-body-sm ${
                  slot.start === slotStart
                    ? "border-brand-700 bg-brand-700 text-white"
                    : slot.available
                      ? "border-control-line bg-surface text-ink"
                      : "border-line bg-surface-2 text-muted"
                }`}
              >
                {slot.label}
              </button>
            ))}
          </div>
        )}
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
            {addresses.map((address) => (
              <label
                key={address.id}
                className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-control border p-3 ${
                  address.id === addressId ? "border-brand-700 bg-brand-50" : "border-line bg-surface"
                }`}
              >
                <input
                  type="radio"
                  name="quote-address"
                  className="mt-1 size-5"
                  checked={address.id === addressId}
                  onChange={() => setAddressId(address.id)}
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-body-sm font-medium text-ink">{address.label}</span>
                  <span className="text-body-sm text-ink-2">
                    {[address.street, address.landmark, `Ward ${address.ward}`]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </span>
              </label>
            ))}
          </div>
        )}
      </Card>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}

      <Button
        disabled={
          pending ||
          !slotStart ||
          !addressId ||
          title.trim().length < 4 ||
          description.trim().length < 10
        }
        onClick={() => void submit()}
      >
        {t.quotes.submit}
      </Button>
    </div>
  );
}
