/**
 * The booking state machine from `docs/03-architecture.md` §5. Every status
 * change goes through `assertTransition`, so a stray update cannot skip a
 * step or revive a closed booking.
 */
import type { BookingStatus } from "@prisma/client";
import { AppError } from "../../lib/errors.ts";

export const ACTIVE_STATUSES: BookingStatus[] = [
  "AWAITING_WORKER",
  "CONFIRMED",
  "EN_ROUTE",
  "IN_PROGRESS",
  "AWAITING_CONFIRMATION",
];

export const TERMINAL_STATUSES: BookingStatus[] = [
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
  "EXPIRED",
];

/**
 * DISPUTED semantics (deliberate): a completed booking under dispute is
 * neither ACTIVE (no work flows through it) nor TERMINAL-listed separately —
 * it stays out of both lists. COMPLETED remains in TERMINAL_STATUSES so SSE
 * streams close on completion (see api bookings/[id]/events route); a dispute
 * reopens office handling via page loads and DISPUTED -> COMPLETED/CANCELLED,
 * not via the live stream. Removing COMPLETED from TERMINAL would keep every
 * completed booking's SSE stream open until its max-duration cap.
 */

/** Allowed edges. Anything absent is rejected. */
const TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  AWAITING_WORKER: ["CONFIRMED", "CANCELLED", "EXPIRED"],
  CONFIRMED: ["EN_ROUTE", "CANCELLED", "NO_SHOW"],
  EN_ROUTE: ["IN_PROGRESS", "CANCELLED", "NO_SHOW"],
  IN_PROGRESS: ["AWAITING_CONFIRMATION", "CANCELLED", "NO_SHOW"],
  // Office may mark a finished-but-unconfirmed job NO_SHOW (customer never
  // showed the code / job voided) with the same ledger reversal as cancel;
  // the admin handler in features/admin must mirror that reversal.
  AWAITING_CONFIRMATION: ["COMPLETED", "CANCELLED", "NO_SHOW"],
  COMPLETED: ["DISPUTED"],
  DISPUTED: ["COMPLETED", "CANCELLED"],
  CANCELLED: [],
  NO_SHOW: [],
  EXPIRED: [],
};

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: BookingStatus, to: BookingStatus): void {
  if (!canTransition(from, to)) {
    throw new AppError("CONFLICT", `Cannot move a booking from ${from} to ${to}.`, 409);
  }
}

export function isActive(status: BookingStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}

export function isTerminal(status: BookingStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

/** Statuses a worker may move a job through, in order. */
export const WORKER_STATUS_ACTIONS = {
  en_route: { from: "CONFIRMED", to: "EN_ROUTE" },
  start: { from: "EN_ROUTE", to: "IN_PROGRESS" },
  finish: { from: "IN_PROGRESS", to: "AWAITING_CONFIRMATION" },
} as const satisfies Record<string, { from: BookingStatus; to: BookingStatus }>;

export type WorkerStatusAction = keyof typeof WORKER_STATUS_ACTIONS;

/** A customer may cancel before the worker has started. */
export function customerMayCancel(status: BookingStatus): boolean {
  return status === "AWAITING_WORKER" || status === "CONFIRMED";
}

/** Human copy key for a status, kept in the i18n dictionary. */
export const STATUS_LABEL_KEYS: Record<BookingStatus, string> = {
  AWAITING_WORKER: "awaitingWorker",
  CONFIRMED: "confirmed",
  EN_ROUTE: "enRoute",
  IN_PROGRESS: "inProgress",
  AWAITING_CONFIRMATION: "awaitingConfirmation",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  DISPUTED: "disputed",
  NO_SHOW: "noShow",
  EXPIRED: "expired",
};
