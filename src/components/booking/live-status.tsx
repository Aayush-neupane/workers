"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { BookingStatus } from "@prisma/client";
import { isTerminal } from "@/features/booking/state";

import { useDict } from "@/i18n/client";

/**
 * Keeps the track page current without a refresh: SSE first, 15-second
 * polling if the stream cannot be opened.
 */
export function LiveStatus({ bookingId, status }: { bookingId: string; status: BookingStatus }) {
  const t = useDict();
  const router = useRouter();

  useEffect(() => {
    if (isTerminal(status)) return;

    let closed = false;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    let current: string = status;

    const refreshIfChanged = (next: string) => {
      if (next !== current) {
        current = next;
        router.refresh();
      }
    };

    const source = new EventSource(`/api/v1/bookings/${bookingId}/events`);
    source.addEventListener("status", (event) => {
      try {
        const payload = JSON.parse((event as MessageEvent<string>).data) as { status: string };
        refreshIfChanged(payload.status);
      } catch {
        // Ignore malformed frames; the stream will send another.
      }
    });

    source.onerror = () => {
      source.close();
      if (closed || pollTimer) return;

      pollTimer = setInterval(() => {
        if (document.hidden) return;
        void fetch(`/api/v1/bookings/${bookingId}`, { credentials: "same-origin" })
          .then((response) => (response.ok ? response.json() : null))
          .then((payload: { data?: { booking?: { status?: string } } } | null) => {
            const next = payload?.data?.booking?.status;
            if (next) refreshIfChanged(next);
          })
          .catch(() => undefined);
      }, 15_000);
    };

    return () => {
      closed = true;
      source.close();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [bookingId, router, status]);

  return (
    <p className="text-caption text-muted" aria-live="polite">
      {isTerminal(status) ? "" : t.booking.updatesAutomatically}
    </p>
  );
}
