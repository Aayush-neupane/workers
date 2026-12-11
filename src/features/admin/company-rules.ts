import { nepalDateKey, nepalInstant } from "../../lib/time.ts";

/** Start and end (exclusive) of the Nepal calendar month before `now`. */
export function previousNepalMonth(now: Date): { start: Date; end: Date } {
  const [year = 1970, month = 1] = nepalDateKey(now).split("-").map(Number);
  const startYear = month === 1 ? year - 1 : year;
  const startMonth = month === 1 ? 12 : month - 1;
  const pad = (value: number) => String(value).padStart(2, "0");
  return {
    start: nepalInstant(`${startYear}-${pad(startMonth)}-01`, 0),
    end: nepalInstant(`${year}-${pad(month)}-01`, 0),
  };
}
