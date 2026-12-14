import { getPrisma } from "@/lib/db";

export type HealthReport = {
  status: "ok" | "degraded";
  version: string;
  checks: { db: "ok" | "fail" };
};

const CACHE_MS = 30_000;
let cached: { report: HealthReport; at: number } | null = null;

/** Database-backed health probe used by /api/health and the uptime monitor.
 * Result cached 30s in-memory so public pings cannot hammer the DB. */
export async function checkHealth(): Promise<HealthReport> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.report;
  const version = process.env.APP_VERSION ?? "0.1.0";

  let report: HealthReport;
  try {
    await getPrisma().$queryRaw`SELECT 1`;
    report = { status: "ok", version, checks: { db: "ok" } };
  } catch {
    report = { status: "degraded", version, checks: { db: "fail" } };
  }
  cached = { report, at: Date.now() };
  return report;
}
