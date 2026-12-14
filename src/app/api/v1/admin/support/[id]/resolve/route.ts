import { supportResolveSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { resolveTicket } from "@/features/admin/support";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("support.resolve", request);
    const { id } = await params;

    const parsed = supportResolveSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Add a resolution note.", parsed.error.flatten().fieldErrors);
    }

    const result = await resolveTicket({
      ticketId: id,
      actorUserId: actor.userId,
      note: parsed.data.note,
    });
    return ok({ resolved: true, alreadyResolved: result.alreadyResolved });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
