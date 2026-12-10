import { companyMemberRemoveSchema, companyMemberSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { addCompanyMember, removeCompanyMember } from "@/features/admin/companies";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("companies.manage", request);
    const { id } = await params;
    const parsed = companyMemberSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the member details.", parsed.error.flatten().fieldErrors);
    }
    const result = await addCompanyMember({
      companyId: id,
      actorUserId: actor.userId,
      payload: parsed.data,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("companies.manage", request);
    const { id } = await params;
    const parsed = companyMemberRemoveSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Choose a member.", parsed.error.flatten().fieldErrors);
    }
    await removeCompanyMember({
      companyId: id,
      userId: parsed.data.userId,
      actorUserId: actor.userId,
    });
    return ok({ removed: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
