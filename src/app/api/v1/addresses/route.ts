import { addressSchema } from "@/contracts/auth";
import { createAddress, listAddresses } from "@/features/auth/addresses";
import { requireActor } from "@/features/auth/session";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    return ok({ addresses: await listAddresses(actor.userId) });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const parsed = addressSchema.safeParse(await readJson(request));

    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the address.", parsed.error.flatten().fieldErrors);
    }

    const address = await createAddress(actor.userId, parsed.data);
    return ok({ address }, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
