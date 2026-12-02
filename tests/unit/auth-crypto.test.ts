import assert from "node:assert/strict";
import test from "node:test";
import {
  decryptString,
  encryptString,
  generateOtpCode,
  hashOtpCode,
  sha256Hex,
  verifyOtpCode,
} from "../../src/lib/crypto.ts";
import {
  base32Decode,
  base32Encode,
  generateTotpSecret,
  totpCode,
  verifyTotp,
} from "../../src/lib/totp.ts";
import { FixedWindowLimiter } from "../../src/lib/rate-limit.ts";

test("OTP hashes verify only the right code", () => {
  const stored = hashOtpCode("123456");
  assert.notEqual(stored, "123456");
  assert.equal(verifyOtpCode("123456", stored), true);
  assert.equal(verifyOtpCode("123457", stored), false);
});

test("OTP hashes are salted, so the same code hashes differently", () => {
  assert.notEqual(hashOtpCode("123456"), hashOtpCode("123456"));
});

test("generated OTPs are six digits", () => {
  for (let index = 0; index < 50; index += 1) {
    assert.match(generateOtpCode(), /^\d{6}$/);
  }
});

test("encryption round-trips and rejects tampering", () => {
  const secret = "test-secret-value";
  const payload = encryptString("JBSWY3DPEHPK3PXP", secret);

  assert.equal(decryptString(payload, secret), "JBSWY3DPEHPK3PXP");
  assert.throws(() => decryptString(payload, "different-secret"));
});

test("token hashes are stable and not reversible", () => {
  assert.equal(sha256Hex("abc"), sha256Hex("abc"));
  assert.notEqual(sha256Hex("abc"), "abc");
});

test("base32 round-trips", () => {
  const bytes = Buffer.from("hello world", "utf8");
  assert.equal(base32Decode(base32Encode(bytes)).toString("utf8"), "hello world");
});

test("TOTP matches the RFC 6238 vector", () => {
  const secret = base32Encode(Buffer.from("12345678901234567890", "utf8"));
  assert.equal(totpCode(secret, { digits: 8, timestamp: 59_000 }), "94287082");
  assert.equal(totpCode(secret, { digits: 8, timestamp: 1_111_111_109_000 }), "07081804");
});

test("TOTP verification accepts drift but not a wrong code", () => {
  const secret = generateTotpSecret();
  const timestamp = 1_700_000_000_000;
  const code = totpCode(secret, { timestamp });

  assert.equal(verifyTotp(secret, code, { timestamp }), true);
  assert.equal(verifyTotp(secret, code, { timestamp: timestamp + 30_000 }), true);
  assert.equal(verifyTotp(secret, "000000", { timestamp }), false);
  assert.equal(verifyTotp(secret, "abc", { timestamp }), false);
});

test("rate limiter blocks past the limit and recovers after the window", () => {
  let now = 0;
  const limiterInstance = new FixedWindowLimiter(() => now);

  assert.equal(limiterInstance.check("phone", 2, 60_000).allowed, true);
  assert.equal(limiterInstance.check("phone", 2, 60_000).allowed, true);

  const blocked = limiterInstance.check("phone", 2, 60_000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterMs, 60_000);

  now = 60_001;
  assert.equal(limiterInstance.check("phone", 2, 60_000).allowed, true);
});
