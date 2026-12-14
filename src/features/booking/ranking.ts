/**
 * Dispatch ranking, kept pure and dependency-free so it can be unit tested:
 * smoothed rating, capped completion count, fairness, stable tie-breaker.
 */
export type WorkerCandidate = {
  id: string;
  displayName: string;
  ratingAvg: number | null;
  ratingCount: number;
  completedJobs: number;
  lastAssignedAt: Date | null;
};

export function rankCandidates<T extends WorkerCandidate>(
  candidates: T[],
  now: Date,
  seed = "",
): T[] {
  return [...candidates].sort((left, right) => {
    const byScore = score(right, now, seed) - score(left, now, seed);
    if (byScore !== 0) return byScore;
    // Explicit tie-breakers: least-recently-assigned first (never assigned
    // counts as longest-waiting), then id for a stable total order.
    const leftWait = left.lastAssignedAt?.getTime() ?? Number.NEGATIVE_INFINITY;
    const rightWait = right.lastAssignedAt?.getTime() ?? Number.NEGATIVE_INFINITY;
    if (leftWait !== rightWait) return leftWait - rightWait;
    return left.id.localeCompare(right.id);
  });
}

function score(worker: WorkerCandidate, now: Date, seed: string): number {
  const priorWeight = 5;
  const priorRating = 4.5;
  const rating = worker.ratingAvg ?? priorRating;
  const smoothed =
    (rating * worker.ratingCount + priorRating * priorWeight) / (worker.ratingCount + priorWeight);

  const completed = Math.min(worker.completedJobs, 100) / 100;

  const hours = worker.lastAssignedAt
    ? Math.max(0, Math.min((now.getTime() - worker.lastAssignedAt.getTime()) / 3_600_000, 168)) / 168
    : 1;

  return smoothed * 0.5 + completed * 0.25 + hours * 0.2 + jitter(worker.id, seed) * 0.05;
}

/** Deterministic 0–1 jitter so equal workers do not always get the same job. */
export function jitter(workerId: string, seed: string): number {
  let hash = 0;
  const input = `${workerId}:${seed}`;
  for (let index = 0; index < input.length; index += 1) {
    hash = (hash * 31 + input.charCodeAt(index)) % 100_000;
  }
  return hash / 100_000;
}

/**
 * A requested saved pro jumps the queue: if they are eligible they get the
 * first offer, everyone else keeps ranked order. Pure, so it is unit tested.
 */
export function preferredFirst<T extends WorkerCandidate>(
  candidates: T[],
  requestedId: string | null | undefined,
): T[] {
  if (!requestedId) return candidates;
  const index = candidates.findIndex((worker) => worker.id === requestedId);
  if (index <= 0) return candidates;
  const preferred = candidates[index] as T;
  return [preferred, ...candidates.slice(0, index), ...candidates.slice(index + 1)];
}
