import { categoryUpdateSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { updateCategory } from "@/features/admin/catalog";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("catalog.edit", request);
    const { id } = await params;

    const parsed = categoryUpdateSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the category details.", parsed.error.flatten().fieldErrors);
    }

    await updateCategory(id, parsed.data, actor.userId);
    return ok({ updated: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
