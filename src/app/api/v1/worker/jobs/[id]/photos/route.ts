import { bookingPhotoSchema } from "@/contracts/booking";
import { requireActor } from "@/features/auth/session";
import { requestBookingPhotoUpload } from "@/features/booking/photos";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;
    const parsed = bookingPhotoSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the photo.", parsed.error.flatten().fieldErrors);
    }
    const ticket = await requestBookingPhotoUpload({
      userId: actor.userId,
      bookingId: id,
      kind: parsed.data.kind,
      contentType: parsed.data.contentType,
      sizeBytes: parsed.data.sizeBytes,
    });
    return ok(ticket, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
