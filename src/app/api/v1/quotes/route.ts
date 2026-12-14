import { createQuoteSchema } from "@/contracts/quotes";
import { requireActor } from "@/features/auth/session";
import { createQuoteRequest } from "@/features/quotes/quotes";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    if (!limiter.check(`quote:create:${actor.userId}`, 5, 60 * 60_000).allowed) {
      throw new AppError("RATE_LIMITED", "Too many quote requests. Try again later.", 429);
    }
    const parsed = createQuoteSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the request.", parsed.error.flatten().fieldErrors);
    }
    const result = await createQuoteRequest({
      userId: actor.userId,
      payload: parsed.data,
      idempotencyKey: request.headers.get("idempotency-key") ?? undefined,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
