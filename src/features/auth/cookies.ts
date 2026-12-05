/** Readable UX hints only. Authorisation still comes from the HttpOnly session. */
export const OFFICE_COOKIE = "sd_office";
export const PREVIEW_COOKIE = "sd_preview";

const OFFICE_ROLES = ["SUPPORT", "VERIFICATION", "ADMIN", "SUPERADMIN"] as const;

export function isOfficeRoles(roles: readonly string[]): boolean {
  return roles.some((role) => (OFFICE_ROLES as readonly string[]).includes(role));
}

export function officeCookieOptions(expiresAt: Date) {
  return {
    httpOnly: false as const,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}

export function previewCookieOptions() {
  return {
    httpOnly: false as const,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 8 * 60 * 60,
  };
}

export function clearedCookieOptions() {
  return {
    httpOnly: false as const,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
  };
}
