"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { getJson, postJson } from "@/lib/client-api";
import { nepalDateKey } from "@/lib/time";

type Slot = {
  start: string;
  end: string;
  date: string;
  label: string;
  available: boolean;
  reason?: string;
};

type SlotsResponse = { date: string; dates: string[]; slots: Slot[] };

export function RescheduleForm({
  bookingId,
  serviceSlug,
}: {
  bookingId: string;
  serviceSlug: string;
}) {
  const t = useDict();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(nepalDateKey(new Date()));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotStart, setSlotStart] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seqRef = useRef(0);

  async function load(day: string) {
    const seq = ++seqRef.current;
    setLoading(true);
    setSlotStart(null);
    setDate(day);
    try {
      const result = await getJson<SlotsResponse>(`/api/v1/services/${serviceSlug}/slots?date=${day}`);
      if (seq !== seqRef.current) return;
      setSlots(result.ok ? result.data.slots : []);
    } catch {
      if (seq === seqRef.current) setSlots([]);
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    void load(nepalDateKey(new Date()));
  }

  async function submit() {
    if (!slotStart) return;
    setPending(true);
    setError(null);
    const result = await postJson<{ requestId: string }>(`/api/v1/bookings/${bookingId}/reschedule`, {
      slotStart,
      reason: reason.trim(),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <Button variant="secondary" size="sm" onClick={toggle}>
        {t.booking.rescheduleCta}
      </Button>
    );
  }

  const available = slots.filter((slot) => slot.available);

  return (
    <div className="flex flex-col gap-3 rounded-control border border-line bg-surface p-3">
      <div className="flex flex-col gap-1">
        <h3 className="text-body font-medium text-ink">{t.booking.rescheduleTitle}</h3>
        <p className="text-body-sm text-ink-2">{t.booking.rescheduleBody}</p>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-body-sm font-medium text-ink">{t.booking.rescheduleDate}</span>
        <input
          type="date"
          value={date}
          min={nepalDateKey(new Date())}
          onChange={(event) => void load(event.target.value)}
          className="min-h-12 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
        />
      </label>

      {loading ? (
        <p className="text-body-sm text-muted">{t.booking.slotsLoading}</p>
      ) : available.length === 0 ? (
        <p className="text-body-sm text-muted">{t.booking.rescheduleNoSlots}</p>
      ) : (
        <div role="group" aria-label={t.booking.slotLabel} className="grid grid-cols-3 gap-2">
          {available.map((slot) => (
            <button
              key={slot.start}
              type="button"
              aria-pressed={slotStart === slot.start}
              onClick={() => setSlotStart(slot.start)}
              className={`min-h-11 rounded-control border px-2 text-body-sm ${
                slotStart === slot.start
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-control-line bg-surface text-ink"
              }`}
            >
              {slot.label}
            </button>
          ))}
        </div>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-body-sm font-medium text-ink">{t.booking.rescheduleReason}</span>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={2}
          maxLength={200}
          className="rounded-control border border-control-line bg-surface p-2 text-body-sm text-ink"
        />
      </label>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}

      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={pending || !slotStart || reason.trim().length < 3}
          onClick={() => void submit()}
        >
          {t.booking.rescheduleSubmit}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
          {t.booking.back}
        </Button>
      </div>
    </div>
  );
}
