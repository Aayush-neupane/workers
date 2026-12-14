import { staffUpdateSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { setStaffRoles } from "@/features/admin/staff";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("staff.manage", request);
    const parsed = staffUpdateSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the roles.", parsed.error.flatten().fieldErrors);
    }
    await setStaffRoles({
      targetUserId: parsed.data.userId,
      actorUserId: actor.userId,
      actorRoles: actor.roles,
      roles: parsed.data.roles,
      reason: parsed.data.reason,
    });
    return ok({ updated: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
