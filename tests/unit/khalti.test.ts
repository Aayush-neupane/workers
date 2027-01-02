import assert from "node:assert/strict";
import test from "node:test";
import { khaltiInitiateBody, khaltiOutcome } from "../../src/features/payments/khalti.ts";

test("Khalti initiate sends paisa and refuses amounts under Rs 10", () => {
  const body = khaltiInitiateBody({
    returnUrl: "https://example.test/return",
    websiteUrl: "https://example.test",
    amountPaisa: 250000,
    purchaseOrderId: "sd_1",
    purchaseOrderName: "Booking SD-1",
  });
  assert.equal(body.amount, 250000);
  assert.equal(body.purchase_order_id, "sd_1");
  assert.throws(() =>
    khaltiInitiateBody({
      returnUrl: "https://example.test/return",
      websiteUrl: "https://example.test",
      amountPaisa: 999,
      purchaseOrderId: "sd_1",
      purchaseOrderName: "Booking SD-1",
    }),
  );
});

test("Khalti lookup statuses map to paid, failed or still pending", () => {
  assert.equal(khaltiOutcome("Completed"), "PAID");
  assert.equal(khaltiOutcome("Expired"), "FAILED");
  assert.equal(khaltiOutcome("User canceled"), "FAILED");
  assert.equal(khaltiOutcome("Pending"), "PENDING");
  assert.equal(khaltiOutcome("Initiated"), "PENDING");
});
