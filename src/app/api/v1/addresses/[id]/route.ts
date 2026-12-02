import { addressUpdateSchema } from "@/contracts/auth";
import { deleteAddress, updateAddress } from "@/features/auth/addresses";
import { requireActor } from "@/features/auth/session";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;
    const parsed = addressUpdateSchema.safeParse(await readJson(request));

    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the address.", parsed.error.flatten().fieldErrors);
    }

    const address = await updateAddress(actor.userId, id, parsed.data);
    return ok({ address });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;

    await deleteAddress(actor.userId, id);
    return ok({ deleted: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
