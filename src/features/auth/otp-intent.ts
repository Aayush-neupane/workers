/** Explicit Log in / Sign up choice on the OTP entry screen. */
export type OtpIntent = "login" | "signup";

export type OtpIntentGate = "proceed" | "account_exists" | "account_not_found";

/**
 * Decides, after the OTP code has been proven (claimed atomically), whether
 * the caller's chosen mode matches reality. No intent = legacy auto flow
 * (create on first code, sign in after) and always proceeds.
 */
export function resolveOtpIntent(
  existedBefore: boolean,
  intent?: OtpIntent,
): OtpIntentGate {
  if (!intent) return "proceed";
  if (intent === "signup" && existedBefore) return "account_exists";
  if (intent === "login" && !existedBefore) return "account_not_found";
  return "proceed";
}
