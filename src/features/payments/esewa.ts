import { createHmac, timingSafeEqual } from "node:crypto";
import { AppError } from "../../lib/errors.ts";

/** eSewa ePay v2: HMAC-SHA256 over "name=value" pairs in signed_field_names order, base64. */
export const ESEWA_SIGNED_FIELDS = "total_amount,transaction_uuid,product_code";

export const ESEWA_URLS = {
  sandbox: {
    form: "https://rc-epay.esewa.com.np/api/epay/main/v2/form",
    status: "https://rc.esewa.com.np/api/epay/transaction/status/",
  },
  live: {
    form: "https://epay.esewa.com.np/api/epay/main/v2/form",
    status: "https://epay.esewa.com.np/api/epay/transaction/status/",
  },
} as const;

export function esewaSign(message: string, secret: string): string {
  return createHmac("sha256", secret).update(message, "utf8").digest("base64");
}

export function esewaMessage(fields: Record<string, string>, names: string): string {
  return names
    .split(",")
    .map((name) => `${name}=${fields[name] ?? ""}`)
    .join(",");
}

/** Whole rupees stay integers ("1"); fractions keep two places ("1500.50"). */
export function esewaRupees(paisa: number): string {
  if (!Number.isSafeInteger(paisa) || paisa <= 0) {
    throw new AppError("VALIDATION", "Amount must be a positive number of paisa.", 422);
  }
  return paisa % 100 === 0 ? String(paisa / 100) : (paisa / 100).toFixed(2);
}

/** Reads eSewa's amount text ("1,000.0") back to integer paisa. */
export function esewaPaisa(text: string): number {
  const clean = text.replaceAll(",", "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) {
    throw new AppError("VALIDATION", "eSewa sent an amount we cannot read.", 422);
  }
  return Math.round(Number(clean) * 100);
}

export function esewaFormFields(input: {
  amountPaisa: number;
  transactionUuid: string;
  productCode: string;
  successUrl: string;
  failureUrl: string;
  secret: string;
}): Record<string, string> {
  if (!/^[A-Za-z0-9-]{3,64}$/.test(input.transactionUuid)) {
    throw new AppError("VALIDATION", "eSewa references use letters, digits and hyphens only.", 422);
  }
  const total = esewaRupees(input.amountPaisa);
  const fields: Record<string, string> = {
    amount: total,
    tax_amount: "0",
    product_service_charge: "0",
    product_delivery_charge: "0",
    total_amount: total,
    transaction_uuid: input.transactionUuid,
    product_code: input.productCode,
    success_url: input.successUrl,
    failure_url: input.failureUrl,
    signed_field_names: ESEWA_SIGNED_FIELDS,
  };
  fields.signature = esewaSign(esewaMessage(fields, ESEWA_SIGNED_FIELDS), input.secret);
  return fields;
}

export type EsewaReturn = {
  transactionCode: string;
  status: string;
  totalAmount: string;
  transactionUuid: string;
  productCode: string;
};

/** Verifies the base64 `data` eSewa returns to success_url. Signature first, always. */
export function parseEsewaReturn(data: string, secret: string): EsewaReturn {
  const invalid = () => new AppError("UNAUTHORIZED", "eSewa response could not be verified.", 401);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(Buffer.from(data, "base64").toString("utf8")) as Record<string, unknown>;
  } catch {
    throw invalid();
  }
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(body)) fields[key] = String(value ?? "");

  const names = fields.signed_field_names ?? "";
  const signed = names.split(",");
  for (const required of ["status", "total_amount", "transaction_uuid", "product_code"]) {
    if (!signed.includes(required)) throw invalid();
  }
  const expected = Buffer.from(esewaSign(esewaMessage(fields, names), secret));
  const given = Buffer.from(fields.signature ?? "");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw invalid();

  return {
    transactionCode: fields.transaction_code ?? "",
    status: fields.status ?? "",
    totalAmount: fields.total_amount ?? "",
    transactionUuid: fields.transaction_uuid ?? "",
    productCode: fields.product_code ?? "",
  };
}

export function esewaStatusUrl(base: string, input: { productCode: string; amountPaisa: number; transactionUuid: string }): string {
  const url = new URL(base);
  url.search = new URLSearchParams({
    product_code: input.productCode,
    total_amount: esewaRupees(input.amountPaisa),
    transaction_uuid: input.transactionUuid,
  }).toString();
  return url.toString();
}
