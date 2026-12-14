import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import {
  parsePaymentWebhook,
  verifyWebhookSignature,
} from "../../src/features/payments/webhook.ts";

const secret = "test-secret-at-least-16-chars";
const body = JSON.stringify({
  reference: "sd_123",
  status: "PAID",
  amountPaisa: 50_000,
});
const signature = createHmac("sha256", secret).update(body).digest("hex");

test("a signed webhook verifies and parses", () => {
  verifyWebhookSignature(body, signature, secret);
  assert.deepEqual(parsePaymentWebhook(body), {
    reference: "sd_123",
    status: "PAID",
    amountPaisa: 50_000,
  });
});

test("a tampered body or wrong secret is rejected", () => {
  assert.throws(() => verifyWebhookSignature(`${body} `, signature, secret), /Invalid payment signature/);
  assert.throws(() => verifyWebhookSignature(body, signature, `${secret}x`), /Invalid payment signature/);
  assert.throws(() => verifyWebhookSignature(body, null, secret), /Missing payment signature/);
});

test("invalid JSON and invalid events are rejected", () => {
  assert.throws(() => parsePaymentWebhook("{"), /valid payment JSON/);
  assert.throws(
    () => parsePaymentWebhook(JSON.stringify({ reference: "sd_1", status: "PAID", amountPaisa: 0 })),
    /Invalid payment event/,
  );
});

test("FAILED parses; REFUNDED is not a webhook status at parser level", () => {
  assert.deepEqual(
    parsePaymentWebhook(JSON.stringify({ reference: "sd_9", status: "FAILED", amountPaisa: 100 })),
    { reference: "sd_9", status: "FAILED", amountPaisa: 100 },
  );
  // Refunds are derived server-side; a REFUNDED callback is rejected here.
  // (Replay/dedupe handling lives in the payments integration, not the parser.)
  assert.throws(
    () => parsePaymentWebhook(JSON.stringify({ reference: "sd_9", status: "REFUNDED", amountPaisa: 100 })),
    /Invalid payment event/,
  );
});

test("float and negative amounts are rejected (integer paisa only)", () => {
  for (const amountPaisa of [100.5, -500, 0.01]) {
    assert.throws(
      () => parsePaymentWebhook(JSON.stringify({ reference: "sd_1", status: "PAID", amountPaisa })),
      /Invalid payment event/,
      `amountPaisa=${amountPaisa}`,
    );
  }
});
