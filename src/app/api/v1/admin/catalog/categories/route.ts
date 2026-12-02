import { categoryCreateSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { createCategory } from "@/features/admin/catalog";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("catalog.edit", request);

    const parsed = categoryCreateSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the category details.", parsed.error.flatten().fieldErrors);
    }

    const id = await createCategory(parsed.data, actor.userId);
    return ok({ id }, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
