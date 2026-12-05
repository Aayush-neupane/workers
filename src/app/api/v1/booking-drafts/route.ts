import { draftBeaconSchema } from "@/contracts/booking";
import { recordDraft } from "@/features/booking/drafts";
import { requireActor } from "@/features/auth/session";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Fire-and-forget slot beacon. Never blocks the booking flow. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const parsed = draftBeaconSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the slot.", parsed.error.flatten().fieldErrors);
    }

    const service = await getPrisma().service.findFirst({
      where: { slug: parsed.data.serviceSlug, isActive: true },
      select: { id: true },
    });
    if (!service) throw new AppError("NOT_FOUND", "That service does not exist.", 404);

    await recordDraft({ userId: actor.userId, serviceId: service.id, slotStart: new Date(parsed.data.slotStart) });
    return ok({ recorded: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
