import { cancelSeries } from "@/features/booking/series";
import { requireActor } from "@/features/auth/session";
import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;
    await cancelSeries({ userId: actor.userId, seriesId: id });
    return ok({ cancelled: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
