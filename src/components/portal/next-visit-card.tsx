import Link from "next/link";
import type { BookingView } from "@/features/booking/booking";
import { STATUS_LABEL_KEYS } from "@/features/booking/state";
import type { Dict } from "@/i18n/dict";
import { formatNpr } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";

/** The one booking a customer opens the app for. */
export function NextVisitCard({ booking, t }: { booking: BookingView; t: Dict }) {
  const status = t.booking.status[STATUS_LABEL_KEYS[booking.status] as keyof typeof t.booking.status];
  const total = Math.max(0, booking.estimatePaisa - booking.discountPaisa);

  return (
    <article className="relative overflow-hidden rounded-sheet bg-brand-900 p-5 text-white shadow-[0_26px_60px_-38px_rgb(11_31_22/0.9)] md:p-7">
      <span aria-hidden="true" className="dot-grid pointer-events-none absolute inset-0 opacity-10" />
      <div className="relative flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="mono-label text-brick-300">{t.bookings.nextVisit}</p>
            <h3 className="mt-2 font-display text-display-lg leading-[1.08] font-semibold tracking-[-0.035em] text-white md:text-display-xl">
              {booking.service.name}
            </h3>
            <p className="mt-1.5 text-body-sm leading-[21px] text-white/70">
              {formatSlotRange(new Date(booking.slotStart), new Date(booking.slotEnd))}
            </p>
          </div>
          <span className="shrink-0 rounded-pill border border-white/20 bg-white/10 px-2.5 py-1 text-caption font-medium text-white/85">
            {status}
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-x-5 gap-y-3 border-t border-white/15 pt-4 sm:grid-cols-3">
          <div>
            <dt className="mono-label text-white/45">{t.bookings.pro}</dt>
            <dd className="mt-0.5 text-body-sm text-white">
              {booking.worker?.name ?? t.bookings.assigning}
            </dd>
          </div>
          <div>
            <dt className="mono-label text-white/45">{t.booking.wardLabel}</dt>
            <dd className="mt-0.5 text-body-sm text-white">
              {booking.ward}
              {booking.addressLabel ? ` · ${booking.addressLabel}` : ""}
            </dd>
          </div>
          <div>
            <dt className="mono-label text-white/45">{t.bookings.total}</dt>
            <dd className="mt-0.5 font-mono text-body-sm tabular text-white">{formatNpr(total)}</dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className={`text-caption ${booking.canRevealCode ? "text-brick-300" : "text-white/55"}`}>
            {booking.canRevealCode ? t.bookings.codeReady : t.bookings.codeAfterJob}
          </span>
          <Link
            href={`/bookings/${booking.id}`}
            className="press group inline-flex min-h-11 items-center gap-3 rounded-pill bg-brick-300 py-1 pr-1 pl-4 text-body-sm font-semibold text-brand-900 transition-colors hover:bg-white"
          >
            {t.bookings.track}
            <span className="flex size-8 items-center justify-center rounded-full bg-brand-900/10 transition-transform duration-[var(--motion-fast)] group-hover:translate-x-0.5">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="size-4"
              >
                <path d="M4 12h15m0 0-5-5m5 5-5 5" />
              </svg>
            </span>
          </Link>
        </div>
      </div>
    </article>
  );
}
