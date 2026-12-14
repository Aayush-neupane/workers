import { requirePermission } from "@/features/auth/session";
import { getFunnel } from "@/features/analytics/analytics";
import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Office funnel for the mobile app; same numbers as the reports page. */
export async function GET(request: Request) {
  try {
    assertSameOrigin(request);
    await requirePermission("reports.view", request);
    const days = Math.min(
      90,
      Math.max(1, Number(new URL(request.url).searchParams.get("days")) || 30),
    );
    const funnel = await getFunnel(days);
    return ok(funnel);
  } catch (error) {
    return handleRouteError(error, request);
  }
}
