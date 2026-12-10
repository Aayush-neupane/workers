import { partDecisionSchema, partRequestSchema } from "@/contracts/booking";
import { requireActor } from "@/features/auth/session";
import { decidePart, requestPart } from "@/features/booking/parts";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** The assigned pro quotes a part; the customer approves or declines. */
export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;

    const parsed = partRequestSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the part details.", parsed.error.flatten().fieldErrors);
    }

    const part = await requestPart({
      workerUserId: actor.userId,
      bookingId: id,
      name: parsed.data.name,
      amountPaisa: parsed.data.amountPaisa,
    });
    return ok({ part }, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;

    const parsed = partDecisionSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Choose a part.", parsed.error.flatten().fieldErrors);
    }

    const part = await decidePart({
      customerUserId: actor.userId,
      bookingId: id,
      partId: parsed.data.partId,
      action: parsed.data.action,
    });
    return ok({ part });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
