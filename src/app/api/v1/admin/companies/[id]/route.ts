import { companyUpdateSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { updateCompany } from "@/features/admin/companies";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("companies.manage", request);
    const { id } = await params;
    const parsed = companyUpdateSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the company details.", parsed.error.flatten().fieldErrors);
    }
    await updateCompany({ companyId: id, actorUserId: actor.userId, payload: parsed.data });
    return ok({ updated: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
