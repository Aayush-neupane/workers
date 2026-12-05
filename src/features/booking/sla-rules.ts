/** SLA: an unassigned booking older than this needs the office now. */
export const SLA_MINUTES = 120;

export function slaBreached(createdAt: Date, now: Date): boolean {
  return now.getTime() - createdAt.getTime() > SLA_MINUTES * 60_000;
}
