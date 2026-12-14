import { z } from "zod";
import { requireActor } from "@/features/auth/session";
import { can } from "@/features/admin/permissions";
import { requestSupportAttachment } from "@/features/support/attachments";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { getPrisma } from "@/lib/db";
import { signedReadUrl } from "@/lib/storage";

export const dynamic = "force-dynamic";

const schema = z.object({
  contentType: z.string().trim().min(1),
  sizeBytes: z.number().int().positive(),
});

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the file.", parsed.error.flatten().fieldErrors);
    }
    const ticket = await requestSupportAttachment({
      userId: actor.userId,
      ticketId: id,
      contentType: parsed.data.contentType,
      sizeBytes: parsed.data.sizeBytes,
      office: can(actor.roles, "support.reply"),
    });
    return ok(ticket, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

/**
 * Re-sign a ticket attachment: 302 to a fresh signed read URL. Mirrors the
 * POST ownership rule (ticket customer, or office with support.reply).
 * `?messageId=` picks the message; without it, the latest attachment wins.
 * (shortcut: current UI reads the server-signed attachmentUrl instead —
 * this endpoint serves expired-link recovery and API clients.)
 */
export async function GET(request: Request, { params }: Params) {
  try {
    const actor = await requireActor(request);
    const { id } = await params;
    const office = can(actor.roles, "support.reply");
    const ticket = await getPrisma().supportTicket.findFirst({
      where: office ? { id } : { id, customerId: actor.userId },
      select: { id: true },
    });
    if (!ticket) {
      return fail(404, "NOT_FOUND", "That ticket does not exist.");
    }

    const messageId = new URL(request.url).searchParams.get("messageId");
    const message = await getPrisma().supportMessage.findFirst({
      where: messageId
        ? { id: messageId, ticketId: id, attachmentKey: { not: null } }
        : { ticketId: id, attachmentKey: { not: null } },
      orderBy: { createdAt: "desc" },
      select: { attachmentKey: true },
    });
    if (!message?.attachmentKey) {
      return fail(404, "NOT_FOUND", "That attachment does not exist.");
    }

    const fresh = new URL(signedReadUrl(message.attachmentKey), request.url).href;
    return Response.redirect(fresh, 302);
  } catch (error) {
    return handleRouteError(error, request);
  }
}
