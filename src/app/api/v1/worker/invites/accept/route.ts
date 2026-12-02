import { acceptInviteSchema } from "@/contracts/worker";
import { requireActor } from "@/features/auth/session";
import { acceptWorkerInvite } from "@/features/worker/onboarding";
import { getPrisma } from "@/lib/db";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const parsed = acceptInviteSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "That invite link is not valid.", parsed.error.flatten().fieldErrors);
    }

    const user = await getPrisma().user.findUniqueOrThrow({
      where: { id: actor.userId },
      select: { phone: true },
    });

    await acceptWorkerInvite({
      userId: actor.userId,
      phone: user.phone,
      token: parsed.data.token,
    });

    return ok({ accepted: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
