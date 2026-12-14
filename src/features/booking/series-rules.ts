/**
 * Weekly-repeat date math on Nepal wall time (+05:45, no DST, so a fixed
 * offset is exact). Pure and unit tested.
 */

export const NEPAL_OFFSET_MINUTES = 5 * 60 + 45;

/** 0 = Sunday … 6 = Saturday, plus minutes since midnight, in Nepal time. */
export function nepalWeekdayMinute(date: Date): { weekday: number; startMinute: number } {
  const shifted = new Date(date.getTime() + NEPAL_OFFSET_MINUTES * 60_000);
  return {
    weekday: shifted.getUTCDay(),
    startMinute: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

export const SERIES_INTERVAL_WEEKS = [1, 2, 4] as const;

/** Weekly repeats only support 1, 2 or 4 week intervals. */
export function assertSeriesInterval(intervalWeeks: number): void {
  if (!(SERIES_INTERVAL_WEEKS as readonly number[]).includes(intervalWeeks)) {
    throw new Error(`intervalWeeks must be one of 1, 2, 4; received ${intervalWeeks}.`);
  }
}

/** Next occurrence strictly after `from`, repeating every `intervalWeeks`. */
export function nextWeeklySlot(
  from: Date,
  weekday: number,
  startMinute: number,
  intervalWeeks = 1,
): Date {
  assertSeriesInterval(intervalWeeks);
  const fromShifted = from.getTime() + NEPAL_OFFSET_MINUTES * 60_000;
  const fromDay = new Date(fromShifted);
  fromDay.setUTCHours(0, 0, 0, 0);

  const ahead = (weekday - fromDay.getUTCDay() + 7) % 7;
  let candidate = fromDay.getTime() + ahead * 86_400_000 + startMinute * 60_000;
  if (candidate <= fromShifted) candidate += 7 * 86_400_000;
  // 2-week and 4-week plans skip whole weeks after the first match.
  candidate += (intervalWeeks - 1) * 7 * 86_400_000;
  return new Date(candidate - NEPAL_OFFSET_MINUTES * 60_000);
}
