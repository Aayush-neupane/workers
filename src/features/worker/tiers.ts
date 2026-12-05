/** Display-only pro tier from finished-job count. No stored rank, no perks. */
export type ProTier = "new" | "rising" | "trusted" | "top";

export function tierFor(completedJobs: number): ProTier {
  if (completedJobs >= 50) return "top";
  if (completedJobs >= 10) return "trusted";
  if (completedJobs >= 1) return "rising";
  return "new";
}

/** Job counts that earn an in-app celebration note. */
export const MILESTONES = [10, 50, 100] as const;

export function milestoneHit(completedJobs: number): boolean {
  return (MILESTONES as readonly number[]).includes(completedJobs);
}
