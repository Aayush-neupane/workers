import { favoriteSchema } from "@/contracts/favorites";
import { listFavorites, toggleFavorite } from "@/features/favorites/favorites";
import { requireActor } from "@/features/auth/session";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    return ok({ favorites: await listFavorites(actor.userId) });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const parsed = favoriteSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Choose a pro.", parsed.error.flatten().fieldErrors);
    }
    return ok(await toggleFavorite({ customerId: actor.userId, workerId: parsed.data.workerId }));
  } catch (error) {
    return handleRouteError(error, request);
  }
}
