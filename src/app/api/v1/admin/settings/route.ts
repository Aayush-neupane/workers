import { settingsUpdateSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { updateAdminSettings } from "@/features/admin/settings";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("settings.edit", request);

    const parsed = settingsUpdateSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the settings.", parsed.error.flatten().fieldErrors);
    }

    await updateAdminSettings(parsed.data, actor.userId);
    return ok({ updated: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
