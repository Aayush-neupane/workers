import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { appOrigin } from "@/lib/api";
import { esewaFormFields } from "./esewa";
import { esewaSettings } from "./provider";

/** Signed eSewa form for a customer's own payment that is still waiting on eSewa. */
export async function esewaCheckoutFor(input: { customerId: string; reference: string }) {
  const payment = await getPrisma().payment.findFirst({
    where: {
      providerRef: input.reference,
      method: "ESEWA",
      status: "PENDING_VERIFICATION",
      booking: { customerId: input.customerId },
    },
    select: { amountPaisa: true },
  });
  if (!payment) throw new AppError("NOT_FOUND", "That payment is not waiting for eSewa.", 404);

  const settings = esewaSettings();
  const origin = appOrigin();
  return {
    action: settings.urls.form,
    amountPaisa: payment.amountPaisa,
    fields: esewaFormFields({
      amountPaisa: payment.amountPaisa,
      transactionUuid: input.reference,
      productCode: settings.productCode,
      successUrl: `${origin}/api/v1/payments/return/esewa`,
      failureUrl: `${origin}/api/v1/payments/return/esewa`,
      secret: settings.secret,
    }),
  };
}
