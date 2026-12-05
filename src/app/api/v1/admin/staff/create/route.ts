import { staffCreateSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { createStaff } from "@/features/admin/staff";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("staff.manage", request);
    const parsed = staffCreateSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the staff details.", parsed.error.flatten().fieldErrors);
    }

    const result = await createStaff({
      ...parsed.data,
      actorUserId: actor.userId,
      actorRoles: actor.roles,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
