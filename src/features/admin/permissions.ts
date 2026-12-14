import type { Role } from "@prisma/client";

/**
 * Fine-grained office permissions. Pages and API routes check a permission,
 * never a role name, so a new role only edits this map.
 */
export const PERMISSIONS = [
  "dashboard.view",
  "bookings.view",
  "bookings.assign",
  "bookings.cancel",
  "bookings.override",
  "workers.view",
  "workers.invite",
  "workers.verify",
  "workers.suspend",
  "catalog.view",
  "catalog.edit",
  "coupons.manage",
  "finance.view",
  "finance.settle",
  "refunds.create",
  "support.view",
  "support.reply",
  "support.resolve",
  "settings.view",
  "settings.edit",
  "staff.manage",
  "reviews.moderate",
  "customers.view",
  "broadcast.send",
  "reports.view",
  "audit.view",
  "companies.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  CUSTOMER: [],
  WORKER: [],
  SUPPORT: [
    "dashboard.view",
    "bookings.view",
    "bookings.cancel",
    "support.view",
    "support.reply",
    "support.resolve",
    "reviews.moderate",
    "customers.view",
  ],
  VERIFICATION: [
    "dashboard.view",
    "bookings.view",
    "workers.view",
    "workers.verify",
    "workers.suspend",
  ],
  // ADMIN keeps every office duty except staff and platform settings,
  // which stay SUPERADMIN-only.
  ADMIN: PERMISSIONS.filter((p) => p !== "staff.manage" && p !== "settings.edit"),
  SUPERADMIN: PERMISSIONS,
};

export function permissionsFor(roles: readonly Role[]): Permission[] {
  const granted = new Set<Permission>();
  for (const role of roles) {
    for (const permission of ROLE_PERMISSIONS[role]) granted.add(permission);
  }
  return [...granted];
}

export function can(roles: readonly Role[], permission: Permission): boolean {
  return roles.some((role) => ROLE_PERMISSIONS[role].includes(permission));
}

/** The landing page for an office account; null means no console access. */
export function landingPath(roles: readonly Role[]): string | null {
  if (can(roles, "dashboard.view")) return "/admin";
  if (can(roles, "workers.verify")) return "/admin/verification";
  return null;
}
