import assert from "node:assert/strict";
import test from "node:test";
import { maskPhone } from "../../src/lib/format.ts";
import { normalizePhone } from "../../src/features/auth/phone.ts";

test("masks a phone number for display", () => {
  assert.equal(maskPhone("9812345678"), "98••••78");
  assert.equal(maskPhone("12"), "••••");
});

test("normalises Nepali numbers and rejects foreign or short ones", () => {
  assert.equal(normalizePhone("9812345678"), "9812345678");
  assert.equal(normalizePhone("+977 981 234 5678"), "9812345678");
  assert.equal(normalizePhone("9779812345678"), "9812345678");
  assert.equal(normalizePhone("981234567"), null);
  assert.equal(normalizePhone("1234567890"), null);
  assert.equal(normalizePhone("+1 415 555 0132"), null);
});
