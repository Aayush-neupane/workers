import assert from "node:assert/strict";
import test from "node:test";
import { REDACTED, redactObject } from "../../src/lib/logger.ts";

test("redacts phone, otp, completion code, address and tokens", () => {
  const result = redactObject({
    event: "booking.created",
    phone: "9812345678",
    otp: "123456",
    completionCode: "4821",
    address: "Ward 5, Damak",
    accessToken: "abc.def.ghi",
    requestId: "3f1b",
  });

  assert.equal(result.phone, REDACTED);
  assert.equal(result.otp, REDACTED);
  assert.equal(result.completionCode, REDACTED);
  assert.equal(result.address, REDACTED);
  assert.equal(result.accessToken, REDACTED);
  assert.equal(result.requestId, "3f1b");
  assert.equal(result.event, "booking.created");
});

test("redacts email, names, payout, storage and network keys too", () => {
  const result = redactObject({
    email: "sita@example.com",
    name: "Sita",
    payout: { amount: 100 },
    accountNo: "1234",
    storageKey: "uploads/id.jpg",
    reviewNote: "late arrival",
    ip: "1.2.3.4",
    ipHash: "abc",
    ward: 4,
  });

  assert.equal(result.email, REDACTED);
  assert.equal(result.name, REDACTED);
  assert.equal(result.payout, REDACTED);
  assert.equal(result.accountNo, REDACTED);
  assert.equal(result.storageKey, REDACTED);
  assert.equal(result.reviewNote, REDACTED);
  assert.equal(result.ip, REDACTED);
  assert.equal(result.ipHash, REDACTED);
  assert.equal(result.ward, 4);
});

test("redacts nested objects and arrays", () => {
  const result = redactObject({
    booking: { id: "b1", customerPhone: "9800000000", ward: 4 },
    customers: [{ phone: "9800000001" }, { city: "Damak" }],
  });

  const booking = result.booking as Record<string, unknown>;
  const customers = result.customers as Array<Record<string, unknown>>;

  assert.equal(booking.id, "b1");
  assert.equal(booking.customerPhone, REDACTED);
  assert.equal(booking.ward, 4);
  assert.equal(customers[0]?.phone, REDACTED);
  assert.equal(customers[1]?.city, "Damak");
});

test("keeps error messages but no stack", () => {
  const result = redactObject({ error: new Error("database unreachable") });
  assert.deepEqual(result.error, {
    name: "Error",
    message: "database unreachable",
  });
});

test("scrubs phone numbers from free-text values, not just sensitive keys", () => {
  const result = redactObject({
    note: "support called 9812345678 about ward 5",
    summary: "customer +9779812345678 confirmed",
  });
  assert.equal(result.note, "support called [redacted] about ward 5");
  assert.doesNotMatch(String(result.summary), /9812345678|977/);
  assert.match(String(result.summary), /\[redacted\]/);
});

test("circular and deeply nested payloads never throw", () => {
  const circular: Record<string, unknown> = { id: "b1" };
  circular.self = circular;
  let result: Record<string, unknown> | undefined;
  assert.doesNotThrow(() => {
    result = redactObject({ booking: circular });
  });
  assert.match(JSON.stringify(result), /circular/);

  let deep: Record<string, unknown> = { leaf: "x" };
  for (let i = 0; i < 12; i += 1) deep = { [`level${i}`]: deep };
  assert.doesNotThrow(() => redactObject(deep));
  assert.match(JSON.stringify(redactObject(deep)), /truncated/);
});

test("does not mutate the input", () => {
  const input = { phone: "9812345678" };
  redactObject(input);
  assert.equal(input.phone, "9812345678");
});
