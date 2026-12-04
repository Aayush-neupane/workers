import { reportProblemSchema } from "@/contracts/booking";
import { reportProblem } from "@/features/booking/dispute";
import { requireActor } from "@/features/auth/session";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;

    const limited = limiter.check(
      `support:${actor.userId}`,
      LIMITS.supportTicket.limit,
      LIMITS.supportTicket.windowMs,
    );
    if (!limited.allowed) {
      throw new AppError("RATE_LIMITED", "Too many tickets. Try again later.", 429);
    }

    const parsed = reportProblemSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the problem details.", parsed.error.flatten().fieldErrors);
    }

    const result = await reportProblem({
      bookingId: id,
      userId: actor.userId,
      subject: parsed.data.subject,
      message: parsed.data.message,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
