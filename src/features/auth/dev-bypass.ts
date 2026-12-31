import "server-only";
import type { Role } from "@prisma/client";
import { getEnv } from "@/lib/env";

/**
 * Local-only account switcher for the seeded accounts. It mints a real web
 * session, so it is disabled unless `DEV_LOGIN=1` *and* `APP_ORIGIN` is a
 * loopback origin: a deployment keeps its public origin, so a stray flag cannot
 * open the switcher there. The page and route answer 404 while it is off.
 */
export function devLoginEnabled(): boolean {
  // Hard gate independent of env parsing: never in production, even if a
  // stray DEV_LOGIN=1 lands there.
  if (process.env.NODE_ENV === "production") return false;
  if (getEnv().DEV_LOGIN !== "1") return false;

  try {
    const host = new URL(getEnv().APP_ORIGIN).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  } catch {
    return false;
  }
}

export type DevPersonaKey = "user" | "pro" | "admin";

export const DEV_PERSONA_ORDER: DevPersonaKey[] = ["user", "pro", "admin"];

export const DEV_PERSONAS: Record<
  DevPersonaKey,
  { label: string; phone: string; roles: Role[]; home: string }
> = {
  user: { label: "Customer", phone: "9800000004", roles: ["CUSTOMER"], home: "/bookings" },
  pro: { label: "Pro", phone: "9800000101", roles: ["WORKER"], home: "/worker/jobs" },
  admin: { label: "Admin", phone: "9800000000", roles: ["ADMIN"], home: "/admin" },
};

export function isDevPersonaKey(value: string | null): value is DevPersonaKey {
  return value !== null && Object.prototype.hasOwnProperty.call(DEV_PERSONAS, value);
}
