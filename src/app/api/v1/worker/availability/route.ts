import { availabilitySchema } from "@/contracts/worker";
import { requireActor } from "@/features/auth/session";
import { getAvailability, replaceAvailability } from "@/features/worker/onboarding";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    return ok({ rows: await getAvailability(actor.userId) });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const parsed = availabilitySchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the availability times.", parsed.error.flatten().fieldErrors);
    }

    await replaceAvailability(actor.userId, parsed.data.rows);
    return ok({ rows: await getAvailability(actor.userId) });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
