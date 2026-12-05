import { z } from "zod";
import { requireActor } from "@/features/auth/session";
import { can } from "@/features/admin/permissions";
import { requestSupportAttachment } from "@/features/support/attachments";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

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
