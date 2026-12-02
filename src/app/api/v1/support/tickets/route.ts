import { supportTicketSchema } from "@/contracts/admin";
import { requireActor } from "@/features/auth/session";
import { createSupportTicket } from "@/features/support/tickets";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);

    const limited = limiter.check(
      `support:${actor.userId}`,
      LIMITS.supportTicket.limit,
      LIMITS.supportTicket.windowMs,
    );
    if (!limited.allowed) {
      throw new AppError("RATE_LIMITED", "Too many tickets. Try again later.", 429);
    }

    const parsed = supportTicketSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the ticket details.", parsed.error.flatten().fieldErrors);
    }

    const ticket = await createSupportTicket({
      customerId: actor.userId,
      subject: parsed.data.subject,
      message: parsed.data.message,
      bookingId: parsed.data.bookingId,
    });

    return ok(ticket, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
