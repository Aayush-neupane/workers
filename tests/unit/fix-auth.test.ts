import assert from "node:assert/strict";
import test from "node:test";
import {
  consentSchema,
  otpVerifySchema,
  phoneSchema,
  wardSchema,
} from "../../src/contracts/auth.ts";
import { normalizePhone } from "../../src/features/auth/phone.ts";
import {
  OFFICE_COOKIE,
  PREVIEW_COOKIE,
  officeCookieOptions,
  previewCookieOptions,
} from "../../src/features/auth/cookies.ts";

test("phoneSchema canonicalizes to the 10-digit local form", () => {
  assert.equal(phoneSchema.parse("+977 9812345678"), "9812345678");
  assert.equal(phoneSchema.parse("9779812345678"), "9812345678");
  assert.equal(phoneSchema.parse("9812345678"), "9812345678");
  assert.equal(phoneSchema.parse(" 981-234-5678 "), "9812345678");
});

test("phoneSchema rejects non-Nepali-mobile shapes", () => {
  assert.equal(phoneSchema.safeParse("1234567890").success, false);
  assert.equal(phoneSchema.safeParse("981234567").success, false);
  assert.equal(phoneSchema.safeParse("+1 415 555 0132").success, false);
});

test("normalizePhone keeps a 10-digit number that starts with 977 intact", () => {
  assert.equal(normalizePhone("9771234567"), "9771234567");
  assert.equal(normalizePhone("+977 9771234567"), "9771234567");
});

test("wardSchema is bounded by Damak coverage (max 10)", () => {
  assert.equal(wardSchema.parse(1), 1);
  assert.equal(wardSchema.parse(10), 10);
  assert.equal(wardSchema.safeParse(11).success, false);
  assert.equal(wardSchema.safeParse(0).success, false);
  assert.equal(wardSchema.safeParse(99).success, false);
});

test("otpVerifySchema defaults purpose to LOGIN-compatible omission", () => {
  const parsed = otpVerifySchema.parse({ phone: "9779812345678", code: "123456" });
  assert.equal(parsed.phone, "9812345678");
  assert.equal(parsed.purpose, undefined);
  assert.equal(parsed.channel, "web");
  assert.equal(
    otpVerifySchema.parse({ phone: "9812345678", code: "123456", purpose: "PHONE_CHANGE" }).purpose,
    "PHONE_CHANGE",
  );
});

test("consentSchema accepts a revocation (granted=false) payload", () => {
  // Persistence of the revocation is DB logic (see recordConsent); the
  // contract must at least let revocations through.
  assert.equal(consentSchema.parse({ kind: "MARKETING", version: "v1", granted: false }).granted, false);
  assert.equal(consentSchema.parse({ kind: "TERMS", version: "v1", granted: true }).granted, true);
});

test("office/preview hint cookies are __Host- prefixed and HttpOnly", () => {
  assert.ok(OFFICE_COOKIE.startsWith("__Host-"));
  assert.ok(PREVIEW_COOKIE.startsWith("__Host-"));
  const office = officeCookieOptions(new Date());
  assert.equal(office.httpOnly, true);
  assert.equal(office.path, "/");
  assert.equal(previewCookieOptions().httpOnly, true);
});
