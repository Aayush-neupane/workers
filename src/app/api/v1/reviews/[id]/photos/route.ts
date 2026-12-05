import { reviewPhotoTicketSchema } from "@/contracts/reviews";
import { requireActor } from "@/features/auth/session";
import { requestReviewPhotoTicket } from "@/features/reviews/photos";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;
    const parsed = reviewPhotoTicketSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Upload a JPEG, PNG or WebP photo up to 5 MB.", parsed.error.flatten().fieldErrors);
    }

    const ticket = await requestReviewPhotoTicket({
      reviewId: id,
      customerId: actor.userId,
      contentType: parsed.data.contentType,
      sizeBytes: parsed.data.sizeBytes,
    });
    return ok(ticket, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
