import type { Dict } from "@/i18n/dict";
import type { Role } from "@prisma/client";
import { can, type Permission } from "./permissions";

export type AdminNavGroup = "overview" | "operations" | "people" | "money" | "catalog" | "system";

export type AdminNavItem = {
  href: string;
  label: string;
  permission: Permission;
  group: AdminNavGroup;
};

export function adminNav(roles: readonly Role[], t: Dict): AdminNavItem[] {
  const ITEMS: AdminNavItem[] = [
    { href: "/admin", label: t.admin.nav.dashboard, permission: "dashboard.view", group: "overview" },
    { href: "/admin/bookings", label: t.admin.nav.bookings, permission: "bookings.view", group: "operations" },
    { href: "/admin/dispatch", label: t.admin.nav.dispatch, permission: "bookings.assign", group: "operations" },
    { href: "/admin/quotes", label: t.admin.nav.quotes, permission: "bookings.assign", group: "operations" },
    { href: "/admin/support", label: t.admin.nav.support, permission: "support.view", group: "operations" },
    { href: "/admin/workers", label: t.admin.nav.workers, permission: "workers.view", group: "people" },
    { href: "/admin/verification", label: t.admin.nav.verification, permission: "workers.verify", group: "people" },
    { href: "/admin/customers", label: t.admin.nav.customers, permission: "customers.view", group: "people" },
    { href: "/admin/companies", label: t.admin.nav.companies, permission: "companies.manage", group: "people" },
    { href: "/admin/reviews", label: t.admin.nav.reviews, permission: "reviews.moderate", group: "people" },
    { href: "/admin/broadcast", label: t.admin.nav.broadcast, permission: "broadcast.send", group: "people" },
    { href: "/admin/staff", label: t.admin.nav.staff, permission: "staff.manage", group: "people" },
    { href: "/admin/finance", label: t.admin.nav.finance, permission: "finance.view", group: "money" },
    { href: "/admin/coupons", label: t.admin.nav.coupons, permission: "coupons.manage", group: "money" },
    { href: "/admin/rewards", label: t.admin.nav.rewards, permission: "finance.view", group: "money" },
    { href: "/admin/reports", label: t.admin.nav.reports, permission: "reports.view", group: "money" },
    { href: "/admin/catalog", label: t.admin.nav.catalog, permission: "catalog.view", group: "catalog" },
    { href: "/admin/settings", label: t.admin.nav.settings, permission: "settings.view", group: "system" },
    { href: "/admin/audit", label: t.admin.nav.audit, permission: "audit.view", group: "system" },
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
  "broadcast.send",
  "companies.manage",
];

export function cantSeeAnyAdminPage(roles: readonly Role[]): boolean {
  return !NAV_PERMISSIONS.some((permission) => can(roles, permission));
}
