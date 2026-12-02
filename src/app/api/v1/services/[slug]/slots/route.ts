import { getPrisma } from "@/lib/db";
import { fail, handleRouteError, ok } from "@/lib/api";
import { BOOKING_HORIZON_DAYS, bookableDates, nepalDateKey, slotsForDate } from "@/lib/time";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    const { slug } = await params;
    const service = await getPrisma().service.findFirst({
      where: { slug, isActive: true },
      select: { id: true },
    });
    if (!service) return fail(404, "NOT_FOUND", "That service does not exist.");

    const now = new Date();
    const requested = new URL(request.url).searchParams.get("date") ?? "";
    const dates = bookableDates(now, BOOKING_HORIZON_DAYS);
    const date = dates.includes(requested) ? requested : nepalDateKey(now);

    return ok({
      date,
      dates,
      slots: slotsForDate(date, now),
      timezone: "Asia/Kathmandu",
    });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
