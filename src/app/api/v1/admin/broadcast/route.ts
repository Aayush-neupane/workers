import { broadcastSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { sendBroadcast } from "@/features/admin/broadcast";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("broadcast.send", request);
    const parsed = broadcastSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the announcement.", parsed.error.flatten().fieldErrors);
    }

    const result = await sendBroadcast({
      ...parsed.data,
      href: parsed.data.href || "/alerts",
      actorUserId: actor.userId,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
