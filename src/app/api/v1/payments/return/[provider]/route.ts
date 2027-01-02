import { confirmPayment } from "@/features/payments/payments";
import { getPaymentDriver } from "@/features/payments/provider";
import { appOrigin, clientIp } from "@/lib/api";
import { createLogger } from "@/lib/logger";
import { LIMITS, limiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ provider: string }> };

/** The browser lands here from the provider; only a verified provider reply can mark paid. */
function back(outcome: string): Response {
  return Response.redirect(new URL(`/bookings?payment=${outcome}`, appOrigin()), 303);
}

export async function GET(request: Request, { params }: Params) {
  const { provider } = await params;
  if (provider !== "esewa" && provider !== "khalti") return back("unknown");

  const limited = limiter.check(
    `payment-return:${clientIp(request) ?? "unknown"}`,
    LIMITS.webhook.limit,
    LIMITS.webhook.windowMs,
  );
  if (!limited.allowed) return back("later");

  try {
    const event = await getPaymentDriver().verifyReturn({
      method: provider === "esewa" ? "ESEWA" : "KHALTI",
      query: new URL(request.url).searchParams,
    });
    if (!event) return back("pending");
    await confirmPayment(event);
    return back("confirmed");
  } catch (error) {
    // Never log the query string: it carries provider payload and references.
    createLogger().warn("payment.return_unconfirmed", {
      provider,
      code: (error as { code?: string }).code ?? "UNKNOWN",
    });
    return back("unconfirmed");
  }
}
