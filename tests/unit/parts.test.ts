import assert from "node:assert/strict";
import test from "node:test";
import { partDecisionSchema, partRequestSchema } from "../../src/contracts/booking.ts";

test("a part quote needs a name and a positive integer paisa price", () => {
  assert.equal(partRequestSchema.safeParse({ name: "Geyser element", amountPaisa: 2_500 }).success, true);
  assert.equal(partRequestSchema.safeParse({ name: "Geyser element", amountPaisa: 25.5 }).success, false);
  assert.equal(partRequestSchema.safeParse({ name: "Geyser element", amountPaisa: 0 }).success, false);
  assert.equal(partRequestSchema.safeParse({ name: " ", amountPaisa: 2_500 }).success, false);
});

test("a decision is only approve or decline with a real id", () => {
  const partId = "3f4a1f2e-8a5b-4c6d-9e7f-0a1b2c3d4e5f";
  assert.equal(partDecisionSchema.safeParse({ partId, action: "approve" }).success, true);
  assert.equal(partDecisionSchema.safeParse({ partId, action: "decline" }).success, true);
  assert.equal(partDecisionSchema.safeParse({ partId: "x", action: "approve" }).success, false);
  assert.equal(partDecisionSchema.safeParse({ partId, action: "refund" }).success, false);
});
