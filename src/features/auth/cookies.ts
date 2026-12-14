/**
 * Readable UX hints only. Authorisation still comes from the HttpOnly session.
 * Names are `__Host-` prefixed (requires Secure + Path=/ + no Domain), so a
 * sibling subdomain cannot plant them. The proxy imports these constants.
 */
export const OFFICE_COOKIE = "__Host-sd_office";
export const PREVIEW_COOKIE = "__Host-sd_preview";

const OFFICE_ROLES = ["SUPPORT", "VERIFICATION", "ADMIN", "SUPERADMIN"] as const;

export function isOfficeRoles(roles: readonly string[]): boolean {
  return roles.some((role) => (OFFICE_ROLES as readonly string[]).includes(role));
}

/**
 * Secure whenever the deployment origin is https or NODE_ENV=production.
 * Loopback dev origins count too: __Host- cookies are rejected without the
 * Secure attribute, and browsers treat localhost as a secure context.
 */
export function cookieSecure(): boolean {
  if (process.env.NODE_ENV === "production") return true;
  const origin = process.env.APP_ORIGIN?.trim() ?? "";
  if (origin.startsWith("https://")) return true;
  try {
    const host = new URL(origin).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

export function officeCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true as const,
    secure: cookieSecure(),
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}

export function previewCookieOptions() {
  return {
    httpOnly: true as const,
    secure: cookieSecure(),
    sameSite: "lax" as const,
    path: "/",
    maxAge: 8 * 60 * 60,
  };
}

export function clearedCookieOptions() {
  return {
    httpOnly: true as const,
    secure: cookieSecure(),
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
  };
}
