/** Pure MFA failure/lockout state (no DB), shared by mfa.ts + tests. */

export const MFA_MAX_FAILED_ATTEMPTS = 5;
export const MFA_LOCKOUT_MS = 15 * 60_000;

export function isMfaLockedOut(
  lockoutUntil: Date | null | undefined,
  now: Date = new Date(),
): boolean {
  return Boolean(lockoutUntil && lockoutUntil.getTime() > now.getTime());
}

/**
 * Next counter state after one failed attempt. Reaching the limit sets the
 * 15-minute lockout and resets the counter, so attempts made during the
 * lockout (rejected at entry) never extend it.
 */
export function nextMfaFailure(
  failedAttempts: number,
  now: Date = new Date(),
): { mfaFailedAttempts: number; mfaLockoutUntil: Date | null } {
  const attempts = Number.isFinite(failedAttempts) ? Math.max(0, Math.floor(failedAttempts)) : 0;
  if (attempts + 1 >= MFA_MAX_FAILED_ATTEMPTS) {
    return { mfaFailedAttempts: 0, mfaLockoutUntil: new Date(now.getTime() + MFA_LOCKOUT_MS) };
  }
  return { mfaFailedAttempts: attempts + 1, mfaLockoutUntil: null };
}

export const MFA_FAILURE_RESET = { mfaFailedAttempts: 0, mfaLockoutUntil: null } as const;
