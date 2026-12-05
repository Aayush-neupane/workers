import { staffStatusSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { removeStaffAccess, setStaffActive } from "@/features/admin/staff";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("staff.manage", request);
    const { id } = await params;
    const parsed = staffStatusSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the staff action.", parsed.error.flatten().fieldErrors);
    }

    if (parsed.data.action === "remove") {
      await removeStaffAccess({
        targetUserId: id,
        actorUserId: actor.userId,
        actorRoles: actor.roles,
        reason: parsed.data.reason,
      });
    } else {
      await setStaffActive({
        targetUserId: id,
        actorUserId: actor.userId,
        actorRoles: actor.roles,
        active: parsed.data.action === "restore",
        reason: parsed.data.reason,
      });
    }
    return ok({ updated: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
