import type { Role } from "@prisma/client";

/** Where a signed-in account lands: office console, pro jobs or customer bookings. */
export function homePathFor(roles: readonly Role[]): string {
  if (roles.some((role) => ["ADMIN", "SUPERADMIN", "SUPPORT", "VERIFICATION"].includes(role))) {
    return "/admin";
  }
  if (roles.includes("WORKER")) return "/worker/jobs";
  return "/bookings";
}
