import { createBookingSchema } from "@/contracts/booking";
import { createBooking, listCustomerBookings } from "@/features/booking/booking";
import { escalateStuckPaidOnline, sweepStuckJobs } from "@/features/booking/expiry";
import { requireActor } from "@/features/auth/session";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    // Read-path fallback: the cron owns stuck-booking sweeps, but a customer
    // opening their list advances anything the cron has not reached yet.
    // Best-effort; the list must render even if a sweep fails.
    try {
      await escalateStuckPaidOnline();
    } catch {
      // Sweep failures are logged inside the function.
    }
    try {
      await sweepStuckJobs();
    } catch {
      // Sweep failures are logged inside the function.
    }
    return ok({ bookings: await listCustomerBookings(actor.userId) });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);

    const limited = limiter.check(
      `booking:${actor.userId}`,
      LIMITS.bookingCreate.limit,
      LIMITS.bookingCreate.windowMs,
    );
    if (!limited.allowed) {
      throw new AppError("RATE_LIMITED", "Too many bookings. Try again later.", 429);
    }

    const key = request.headers.get("idempotency-key")?.trim() ?? "";
    if (key.length < 8 || key.length > 128) {
      throw new AppError("VALIDATION", "Send an Idempotency-Key header.", 400);
    }

    const parsed = createBookingSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the booking details.", parsed.error.flatten().fieldErrors);
    }

    const created = await createBooking({
      actor: { userId: actor.userId, roles: actor.roles },
      payload: parsed.data,
      idempotencyKey: key,
    });

    return ok(
      {
        booking: {
          id: created.bookingId,
          bookingNo: created.bookingNo,
          status: created.status,
        },
        discountPaisa: created.discountPaisa,
      },
      { status: 201 },
    );
  } catch (error) {
    return handleRouteError(error, request);
  }
}
