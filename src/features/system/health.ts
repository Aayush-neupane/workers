import { getPrisma } from "@/lib/db";

export type HealthReport = {
  status: "ok" | "degraded";
  version: string;
  checks: { db: "ok" | "fail" };
};

/** Database-backed health probe used by /api/health and the uptime monitor. */
export async function checkHealth(): Promise<HealthReport> {
  const version = process.env.APP_VERSION ?? "0.1.0";

  try {
    await getPrisma().$queryRaw`SELECT 1`;
    return { status: "ok", version, checks: { db: "ok" } };
  } catch {
    return { status: "degraded", version, checks: { db: "fail" } };
  }
}
