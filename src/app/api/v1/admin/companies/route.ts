import { companyCreateSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { createCompany } from "@/features/admin/companies";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("companies.manage", request);
    const parsed = companyCreateSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the company details.", parsed.error.flatten().fieldErrors);
    }
    const result = await createCompany(parsed.data, actor.userId);
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
