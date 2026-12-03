import { supportReplySchema } from "@/contracts/admin";
import { requireActor } from "@/features/auth/session";
import { replyAsCustomer } from "@/features/support/tickets";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;
    const parsed = supportReplySchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Write a reply.", parsed.error.flatten().fieldErrors);
    }
    await replyAsCustomer({
      ticketId: id,
      userId: actor.userId,
      body: parsed.data.body,
      attachmentKey: parsed.data.attachmentKey,
    });
    return ok({ replied: true }, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
