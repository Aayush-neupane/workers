import { profileUpdateSchema } from "@/contracts/auth";
import { listAddresses } from "@/features/auth/addresses";
import { getProfile, updateProfile } from "@/features/auth/profile";
import { requireActor } from "@/features/auth/session";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    const [profile, addresses] = await Promise.all([
      getProfile(actor.userId),
      listAddresses(actor.userId),
    ]);
    return ok({ user: profile, addresses });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const parsed = profileUpdateSchema.safeParse(await readJson(request));

    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check your details.", parsed.error.flatten().fieldErrors);
    }

    const profile = await updateProfile(actor.userId, parsed.data);
    return ok({ user: profile });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
