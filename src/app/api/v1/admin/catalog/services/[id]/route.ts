import { serviceUpdateSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { updateService } from "@/features/admin/catalog";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("catalog.edit", request);
    const { id } = await params;

    const parsed = serviceUpdateSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the service details.", parsed.error.flatten().fieldErrors);
    }

    await updateService(id, parsed.data, actor.userId);
    return ok({ updated: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
