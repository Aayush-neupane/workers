/**
 * Damak runs on Asia/Kathmandu (UTC+05:45, no daylight saving). Slots are
 * stored as UTC instants and only rendered in local time.
 */
const NEPAL_OFFSET_MINUTES = 5 * 60 + 45;
const DAY_MINUTES = 24 * 60;

/** Two-hour windows, 08:00–18:00, Monday to Saturday. */
export const SLOT_START_MINUTES = [8 * 60, 10 * 60, 12 * 60, 14 * 60, 16 * 60] as const;
export const SLOT_MINUTES = 120;
export const BOOKING_LEAD_MINUTES = 120;
export const SAME_DAY_CUTOFF_MINUTES = 16 * 60;
export const BOOKING_HORIZON_DAYS = 14;

export type SlotWindow = {
  /** ISO instant, UTC. */
  start: string;
  end: string;
  /** Nepal-local date key, YYYY-MM-DD. */
  date: string;
  label: string;
  available: boolean;
  reason?: string;
};

function pad(value: number, size = 2): string {
  return String(value).padStart(size, "0");
}

/** Nepal-local calendar date of an instant. */
export function nepalDateKey(instant: Date): string {
  const shifted = new Date(instant.getTime() + NEPAL_OFFSET_MINUTES * 60_000);
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

/** 0 = Sunday … 6 = Saturday, in Nepal. */
export function nepalWeekday(instant: Date): number {
  const shifted = new Date(instant.getTime() + NEPAL_OFFSET_MINUTES * 60_000);
  return shifted.getUTCDay();
}

/** Builds the UTC instant for a Nepal-local wall clock time. */
export function nepalInstant(dateKey: string, minutesFromMidnight: number): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) throw new Error(`Invalid date key: ${dateKey}`);
  if (!Number.isInteger(minutesFromMidnight) || minutesFromMidnight < 0 || minutesFromMidnight >= DAY_MINUTES) {
    throw new Error(`Invalid minutes from midnight: ${minutesFromMidnight}`);
  }
  const [, year, month, day] = match;
  const midnightUtc = Date.UTC(Number(year), Number(month) - 1, Number(day));
  // Date.UTC rolls Feb 30 into March; reject anything that is not a real date.
  const check = new Date(midnightUtc);
  if (
    check.getUTCFullYear() !== Number(year) ||
    check.getUTCMonth() + 1 !== Number(month) ||
    check.getUTCDate() !== Number(day)
  ) {
    throw new Error(`Invalid calendar date: ${dateKey}`);
  }
  return new Date(midnightUtc + (minutesFromMidnight - NEPAL_OFFSET_MINUTES) * 60_000);
}

/** "8:00 – 10:00 AM" for a two-hour window. */
export function slotLabel(start: Date, end: Date): string {
  const startShifted = new Date(start.getTime() + NEPAL_OFFSET_MINUTES * 60_000);
  const endShifted = new Date(end.getTime() + NEPAL_OFFSET_MINUTES * 60_000);
  const startHour = startShifted.getUTCHours();
  const endHour = endShifted.getUTCHours();

  const startText = `${startHour % 12 === 0 ? 12 : startHour % 12}:${pad(startShifted.getUTCMinutes())} ${startHour < 12 ? "AM" : "PM"}`;
  const endText = `${endHour % 12 === 0 ? 12 : endHour % 12}:${pad(endShifted.getUTCMinutes())} ${endHour < 12 ? "AM" : "PM"}`;
  return `${startText} – ${endText}`;
}

/**
 * The bookable windows for one Nepal-local date. Availability is a server
 * decision: lead time, the same-day cutoff, Sunday closure and the horizon.
 */
export function slotsForDate(dateKey: string, now: Date): SlotWindow[] {
  const dayStart = nepalInstant(dateKey, 0);
  const todayKey = nepalDateKey(now);
  const windows: SlotWindow[] = [];

  for (const minutes of SLOT_START_MINUTES) {
    const start = nepalInstant(dateKey, minutes);
    const end = new Date(start.getTime() + SLOT_MINUTES * 60_000);
    const availability = slotAvailability(start, dateKey, dayStart, todayKey, now);
    windows.push({
      start: start.toISOString(),
      end: end.toISOString(),
      date: dateKey,
      label: slotLabel(start, end),
      available: availability.available,
      ...(availability.reason ? { reason: availability.reason } : {}),
    });
  }

  return windows;
}

function slotAvailability(
  start: Date,
  dateKey: string,
  dayStart: Date,
  todayKey: string,
  now: Date,
): { available: boolean; reason?: string } {
  const weekday = nepalWeekday(dayStart);
  if (weekday === 0) return { available: false, reason: "Closed on Sundays" };

  if (dateKey < todayKey) return { available: false, reason: "That day has passed" };

  const horizonMs = BOOKING_HORIZON_DAYS * DAY_MINUTES * 60_000;
  if (start.getTime() - now.getTime() > horizonMs) {
    return { available: false, reason: "Too far ahead" };
  }

  if (dateKey === todayKey) {
    const nowMinutes = localMinutes(now);
    if (nowMinutes >= SAME_DAY_CUTOFF_MINUTES) {
      return { available: false, reason: "Same-day booking closed at 4 PM" };
    }
  }

  if (start.getTime() - now.getTime() < BOOKING_LEAD_MINUTES * 60_000) {
    return { available: false, reason: "Needs 2 hours notice" };
  }

  return { available: true };
}

function localMinutes(instant: Date): number {
  const shifted = new Date(instant.getTime() + NEPAL_OFFSET_MINUTES * 60_000);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

/**
 * The next dates a customer can choose from, today included. Only dates with
 * at least one available slot are listed, so Sundays and fully-closed days
 * never appear as choices. Server and client both use this.
 */
export function bookableDates(now: Date, count = BOOKING_HORIZON_DAYS): string[] {
  const dates: string[] = [];
  for (let offset = 0; dates.length < count && offset < count + 7; offset += 1) {
    const key = nepalDateKey(new Date(now.getTime() + offset * DAY_MINUTES * 60_000));
    if (dates.includes(key)) continue;
    if (slotsForDate(key, now).some((slot) => slot.available)) dates.push(key);
  }
  return dates;
}

/**
 * True when the instant sits exactly on a two-hour window of a Mon–Sat day.
 * Guards against a client inventing its own slot.
 */
export function isOnSlotGrid(instant: Date): boolean {
  if (instant.getUTCSeconds() !== 0 || instant.getUTCMilliseconds() !== 0) return false;
  if (nepalWeekday(instant) === 0) return false;
  const minutes = localMinutes(instant);
  return (SLOT_START_MINUTES as readonly number[]).includes(minutes);
}

export function slotEndFor(instant: Date): Date {
  return new Date(instant.getTime() + SLOT_MINUTES * 60_000);
}

/** Human date for the UI, always in Nepali local time. */
export function formatDay(dateKey: string, style: "short" | "long" = "short"): string {
  const instant = nepalInstant(dateKey, 12 * 60);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kathmandu",
    weekday: "short",
    day: "numeric",
    month: style === "long" ? "long" : "short",
  }).format(instant);
}

export function formatDateTime(instant: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kathmandu",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(instant);
}

export function formatSlotRange(start: Date, end: Date): string {
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kathmandu",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(start);
  return `${date}, ${slotLabel(start, end)}`;
}
