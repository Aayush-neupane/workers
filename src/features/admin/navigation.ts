import { en } from "@/i18n/en";
import type { Role } from "@prisma/client";
import { can, type Permission } from "./permissions";

export type AdminNavItem = { href: string; label: string; permission: Permission };

const ITEMS: { href: string; label: string; permission: Permission }[] = [
  { href: "/admin", label: en.admin.nav.dashboard, permission: "dashboard.view" },
  { href: "/admin/bookings", label: en.admin.nav.bookings, permission: "bookings.view" },
  { href: "/admin/dispatch", label: en.admin.nav.dispatch, permission: "bookings.assign" },
  { href: "/admin/quotes", label: en.admin.nav.quotes, permission: "bookings.view" },
  { href: "/admin/workers", label: en.admin.nav.workers, permission: "workers.view" },
  { href: "/admin/verification", label: en.admin.nav.verification, permission: "workers.verify" },
  { href: "/admin/customers", label: en.admin.nav.customers, permission: "customers.view" },
  { href: "/admin/reviews", label: en.admin.nav.reviews, permission: "reviews.moderate" },
  { href: "/admin/catalog", label: en.admin.nav.catalog, permission: "catalog.view" },
  { href: "/admin/finance", label: en.admin.nav.finance, permission: "finance.view" },
  { href: "/admin/support", label: en.admin.nav.support, permission: "support.view" },
  { href: "/admin/settings", label: en.admin.nav.settings, permission: "settings.view" },
  { href: "/admin/audit", label: en.admin.nav.audit, permission: "audit.view" },
];

export function adminNav(roles: readonly Role[]): AdminNavItem[] {
  return ITEMS.filter((item) => can(roles, item.permission));
}

export function cantSeeAnyAdminPage(roles: readonly Role[]): boolean {
  return adminNav(roles).length === 0;
}
