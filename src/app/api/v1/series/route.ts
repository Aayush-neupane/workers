import { seriesCreateSchema } from "@/contracts/booking";
import { createSeriesFromBooking, listSeries } from "@/features/booking/series";
import { requireActor } from "@/features/auth/session";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    return ok({ series: await listSeries(actor.userId) });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const parsed = seriesCreateSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the booking.", parsed.error.flatten().fieldErrors);
    }
    const result = await createSeriesFromBooking({
      userId: actor.userId,
      bookingId: parsed.data.bookingId,
      intervalWeeks: parsed.data.intervalWeeks,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
