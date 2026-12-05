import { supportReplySchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { replyToTicket } from "@/features/admin/support";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("support.reply", request);
    const { id } = await params;

    const parsed = supportReplySchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Write a reply.", parsed.error.flatten().fieldErrors);
    }

    await replyToTicket({
      ticketId: id,
      actorUserId: actor.userId,
      body: parsed.data.body,
      attachmentKey: parsed.data.attachmentKey,
    });
    return ok({ replied: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
