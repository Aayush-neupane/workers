import "server-only";
import type { Role } from "@prisma/client";
import { getEnv } from "@/lib/env";

/**
 * Shortcut sign-in for the seeded accounts. `DEV_LOGIN=1` opens it only on a
 * loopback origin; `DEMO_LOGIN=1` opens it on a public origin for a demo
 * deployment. Both are refused when the runtime environment is production
 * (env.ts also rejects DEMO_LOGIN there). The runtime parsed env is used so a
 * production build started with NODE_ENV=development can run the demo.
 */
export function devLoginEnabled(): boolean {
  let env;
  try {
    env = getEnv();
  } catch {
    return false;
  }
  if (env.NODE_ENV === "production") return false;
  if (env.DEMO_LOGIN === "1") return true;
  if (env.DEV_LOGIN !== "1") return false;

  try {
    const host = new URL(env.APP_ORIGIN).hostname;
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
