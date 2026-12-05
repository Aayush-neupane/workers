/**
 * Festival band windows, verified against the 2083 gazette (Dashain tika
 * Oct 21 2026, Bhai Tika Nov 11 2026). Lunar dates move every year: when the
 * 2084 notice drops, replace these windows — never show a stale countdown.
 */

export type Festival = "dashain" | "tihar";

type Window = { festival: Festival; start: string; peak: string; end: string };

const WINDOWS: Window[] = [
  { festival: "dashain", start: "2026-09-30", end: "2026-10-23", peak: "2026-10-21" },
  { festival: "tihar", start: "2026-10-18", end: "2026-11-12", peak: "2026-11-08" },
];

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function festivalFor(now: Date): { festival: Festival; daysToPeak: number } | null {
  const today = dayKey(now);
  const hit = WINDOWS.find((window) => today >= window.start && today <= window.end) ?? null;
  if (!hit) return null;
  const daysToPeak = Math.round(
    (new Date(`${hit.peak}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) /
      86_400_000,
  );
  return { festival: hit.festival, daysToPeak: Math.max(0, daysToPeak) };
}
