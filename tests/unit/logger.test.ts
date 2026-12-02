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

test("redacts nested objects and arrays", () => {
  const result = redactObject({
    booking: { id: "b1", customerPhone: "9800000000", ward: 4 },
    customers: [{ phone: "9800000001" }, { name: "Sita" }],
  });

  const booking = result.booking as Record<string, unknown>;
  const customers = result.customers as Array<Record<string, unknown>>;

  assert.equal(booking.id, "b1");
  assert.equal(booking.customerPhone, REDACTED);
  assert.equal(booking.ward, 4);
  assert.equal(customers[0]?.phone, REDACTED);
  assert.equal(customers[1]?.name, "Sita");
});

test("keeps error messages but no stack", () => {
  const result = redactObject({ error: new Error("database unreachable") });
  assert.deepEqual(result.error, {
    name: "Error",
    message: "database unreachable",
  });
});

test("does not mutate the input", () => {
  const input = { phone: "9812345678" };
  redactObject(input);
  assert.equal(input.phone, "9812345678");
});
