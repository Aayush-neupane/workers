import { declineOfferSchema } from "@/contracts/booking";
import { requireActor } from "@/features/auth/session";
import { declineOffer, offerNext } from "@/features/booking/dispatch";
import { smsEscalated } from "@/features/booking/notify";
import { getPrisma } from "@/lib/db";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const { id } = await params;

    const parsed = declineOfferSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Tell us why you are declining.", parsed.error.flatten().fieldErrors);
    }

    const bookingId = await declineOffer(id, actor.userId, parsed.data.reason);
    const next = await offerNext(bookingId);

    if (next.kind === "escalated") {
      const booking = await getPrisma().booking.findUnique({
        where: { id: bookingId },
        select: { id: true, bookingNo: true, customer: { select: { id: true, phone: true } } },
      });
      if (booking) {
        await smsEscalated({
          userId: booking.customer.id,
          phone: booking.customer.phone,
          bookingId: booking.id,
          bookingNo: booking.bookingNo,
        });
      }
    }

    return ok({ declined: true, dispatch: next.kind });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
