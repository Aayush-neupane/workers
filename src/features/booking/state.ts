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

/** Allowed edges. Anything absent is rejected. */
const TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  // Nothing writes REQUESTED (bookings start at AWAITING_WORKER); the key
  // only satisfies the Record type for the legacy enum value.
  REQUESTED: ["AWAITING_WORKER", "CANCELLED", "EXPIRED"],
  AWAITING_WORKER: ["CONFIRMED", "CANCELLED", "EXPIRED"],
  CONFIRMED: ["EN_ROUTE", "CANCELLED", "NO_SHOW"],
  EN_ROUTE: ["IN_PROGRESS", "CANCELLED", "NO_SHOW"],
  IN_PROGRESS: ["AWAITING_CONFIRMATION", "CANCELLED", "NO_SHOW"],
  AWAITING_CONFIRMATION: ["COMPLETED", "CANCELLED"],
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
  REQUESTED: "requested",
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
