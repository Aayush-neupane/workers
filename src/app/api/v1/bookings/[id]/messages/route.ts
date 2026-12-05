import { chatMessageSchema } from "@/contracts/booking";
import { listMessages, postMessage } from "@/features/booking/messages";
import { requireActor } from "@/features/auth/session";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    const actor = await requireActor(request);
    const { id } = await params;
    return ok({ messages: await listMessages(id, { userId: actor.userId, roles: actor.roles }) });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;
    const parsed = chatMessageSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the message.", parsed.error.flatten().fieldErrors);
    }
    const result = await postMessage({
      bookingId: id,
      viewer: { userId: actor.userId, roles: actor.roles },
      body: parsed.data.body,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
