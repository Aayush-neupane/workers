import { NextResponse } from "next/server";
import { checkHealth } from "@/features/system/health";
import { createLogger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = request.headers.get("x-request-id") ?? undefined;
  const logger = createLogger(requestId);
  const startedAt = Date.now();

  try {
    const report = await checkHealth();
    const healthy = report.status === "ok";

    logger.info("health.checked", {
      route: "/api/health",
      status: healthy ? 200 : 503,
      durationMs: Date.now() - startedAt,
      db: report.checks.db,
    });

    // Public minimal shape: version/db detail stays server-side in logs.
    return NextResponse.json(
      { data: { ok: healthy } },
      {
        status: healthy ? 200 : 503,
        headers: { "cache-control": "no-store" },
      },
    );
  } catch {
    logger.error("health.checked", { route: "/api/health", status: 503 });
    return NextResponse.json(
      { data: { ok: false } },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
