import { createQuoteSchema } from "@/contracts/quotes";
import { requireActor } from "@/features/auth/session";
import { createQuoteRequest } from "@/features/quotes/quotes";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const parsed = createQuoteSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the request.", parsed.error.flatten().fieldErrors);
    }
    const result = await createQuoteRequest({ userId: actor.userId, payload: parsed.data });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
