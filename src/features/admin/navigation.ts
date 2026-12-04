import type { Dict } from "@/i18n/dict";
import type { Role } from "@prisma/client";
import { can, type Permission } from "./permissions";

export type AdminNavItem = { href: string; label: string; permission: Permission };

export function adminNav(roles: readonly Role[], t: Dict): AdminNavItem[] {
  const ITEMS: { href: string; label: string; permission: Permission }[] = [
    { href: "/admin", label: t.admin.nav.dashboard, permission: "dashboard.view" },
    { href: "/admin/bookings", label: t.admin.nav.bookings, permission: "bookings.view" },
    { href: "/admin/dispatch", label: t.admin.nav.dispatch, permission: "bookings.assign" },
    { href: "/admin/quotes", label: t.admin.nav.quotes, permission: "bookings.view" },
    { href: "/admin/workers", label: t.admin.nav.workers, permission: "workers.view" },
    { href: "/admin/verification", label: t.admin.nav.verification, permission: "workers.verify" },
    { href: "/admin/customers", label: t.admin.nav.customers, permission: "customers.view" },
    { href: "/admin/reviews", label: t.admin.nav.reviews, permission: "reviews.moderate" },
  { href: "/admin/reports", label: t.admin.nav.reports, permission: "reports.view" },
    { href: "/admin/catalog", label: t.admin.nav.catalog, permission: "catalog.view" },
    { href: "/admin/finance", label: t.admin.nav.finance, permission: "finance.view" },
    { href: "/admin/support", label: t.admin.nav.support, permission: "support.view" },
    { href: "/admin/settings", label: t.admin.nav.settings, permission: "settings.view" },
  { href: "/admin/staff", label: t.admin.nav.staff, permission: "staff.manage" },
    { href: "/admin/audit", label: t.admin.nav.audit, permission: "audit.view" },
  ];

  return ITEMS.filter((item) => can(roles, item.permission));
}

const NAV_PERMISSIONS: Permission[] = [
  "dashboard.view",
  "bookings.view",
  "bookings.assign",
  "workers.view",
  "workers.verify",
  "customers.view",
  "reviews.moderate",
  "catalog.view",
  "finance.view",
  "support.view",
  "settings.view",
  "audit.view",
];

export function cantSeeAnyAdminPage(roles: readonly Role[]): boolean {
  return !NAV_PERMISSIONS.some((permission) => can(roles, permission));
}
