import { requireActor } from "@/features/auth/session";
import { listNotifications, markAllRead } from "@/features/notifications/notifications";
import { assertSameOrigin, handleRouteError, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    return ok({ notifications: await listNotifications(actor.userId) });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    await markAllRead(actor.userId);
    return ok({ updated: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
