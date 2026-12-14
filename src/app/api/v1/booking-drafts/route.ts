import { draftBeaconSchema } from "@/contracts/booking";
import { recordDraft } from "@/features/booking/drafts";
import { resolveBookableSlot } from "@/features/booking/slots";
import { requireActor } from "@/features/auth/session";
import { limiter } from "@/lib/rate-limit";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Fire-and-forget slot beacon. Never blocks the booking flow. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    if (!limiter.check(`draft:${actor.userId}`, 30, 60_000).allowed) {
      throw new AppError("RATE_LIMITED", "Too many draft saves. Try again later.", 429);
    }
    const parsed = draftBeaconSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the slot.", parsed.error.flatten().fieldErrors);
    }

    const service = await getPrisma().service.findFirst({
      where: { slug: parsed.data.serviceSlug, isActive: true },
      select: { id: true },
    });
    if (!service) throw new AppError("NOT_FOUND", "That service does not exist.", 404);

    const slot = resolveBookableSlot(new Date(parsed.data.slotStart), new Date());
    if (!slot.ok) {
      throw new AppError("VALIDATION", slot.message, 422, { slotStart: [slot.message] });
    }

    // Route-level cap (fn-level in features/booking/drafts is preferred —
    // that file belongs to the booking agent).
    const drafts = await getPrisma().bookingDraft.count({ where: { userId: actor.userId } });
    if (drafts >= 20) return ok({ recorded: false });

    await recordDraft({ userId: actor.userId, serviceId: service.id, slotStart: new Date(parsed.data.slotStart) });
    return ok({ recorded: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
