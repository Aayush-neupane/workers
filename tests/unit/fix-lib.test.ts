import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
import test from "node:test";
import { toCsv } from "../../src/lib/csv.ts";
import { maskPhone } from "../../src/lib/format.ts";
import { REDACTED, isSensitiveKey, redactObject, scrubText } from "../../src/lib/logger.ts";
import { safeInternalPath } from "../../src/lib/paths.ts";
import { FixedWindowLimiter } from "../../src/lib/rate-limit.ts";
import { assertSafeStorageKey, sniffContentType } from "../../src/lib/storage-key.ts";
import { isOnSlotGrid, nepalInstant, slotLabel } from "../../src/lib/time.ts";
import { constantTimeEqual, decryptString, encryptString } from "../../src/lib/crypto.ts";
import { generateTotpSecret, totpCode, verifyTotp, verifyTotpStep } from "../../src/lib/totp.ts";
import {
  PushPayloadTooLargeError,
  encryptPushPayload,
  isAllowedPushEndpoint,
} from "../../src/lib/push-crypto.ts";
import { getJson } from "../../src/lib/client-api.ts";
import { __resetEnvCache, getEnv } from "../../src/lib/env.ts";
import { parseInboundWhatsApp } from "../../src/lib/whatsapp-rules.ts";

test("csv: leading space/BOM/control before a formula char is neutralised, numbers stay numeric", () => {
  assert.equal(toCsv([["  =HYPERLINK(x)"]]), "'  =HYPERLINK(x)");
  assert.equal(toCsv([["\uFEFF=cmd"]]), "'\uFEFF=cmd");
  assert.equal(toCsv([["\t+cmd"]]), "'\t+cmd");
  assert.equal(toCsv([[-42, 1.5]]), "-42,1.5");
  assert.equal(toCsv([["-2"]]), "'-2");
  assert.equal(toCsv([["plain"]]), "plain");
});

test("paths: control chars, whitespace, backslash and encoded forms in first segment rejected", () => {
  assert.equal(safeInternalPath("/bookings/1"), "/bookings/1");
  assert.equal(safeInternalPath("/bookings/1?x=1"), "/bookings/1?x=1");
  assert.equal(safeInternalPath("/%09/evil"), "/account");
  assert.equal(safeInternalPath("/%0a/evil"), "/account");
  assert.equal(safeInternalPath("/%5cevil"), "/account");
  assert.equal(safeInternalPath("/%2f%2fevil.test"), "/account");
  assert.equal(safeInternalPath("/\\evil.test"), "/account");
  assert.equal(safeInternalPath("/foo bar"), "/account");
  assert.equal(safeInternalPath("/foo\tbar"), "/account");
  assert.equal(safeInternalPath("//evil.test"), "/account");
});

test("rate-limit: limit 0 (and negative) denies with remaining 0", () => {
  const limiter = new FixedWindowLimiter(() => 1_000);
  assert.deepEqual(limiter.check("k", 0, 60_000), { allowed: false, remaining: 0, retryAfterMs: 0 });
  assert.equal(limiter.check("k", -1, 60_000).allowed, false);
  assert.equal(limiter.check("k", -1, 60_000).remaining, 0);
});

test("rate-limit: sliding window does not double-allow across a boundary", () => {
  let now = 0;
  const limiter = new FixedWindowLimiter(() => now);
  assert.equal(limiter.check("k", 2, 60_000).allowed, true);
  now = 59_000;
  assert.equal(limiter.check("k", 2, 60_000).allowed, true);
  // Both hits are still inside the trailing window: blocked. A fixed window
  // would allow 2 more right after the 60_000 boundary (2x burst).
  now = 59_500;
  assert.equal(limiter.check("k", 2, 60_000).allowed, false);
  // At 60_500 the first hit has aged out, so exactly one more is allowed...
  now = 60_500;
  assert.equal(limiter.check("k", 2, 60_000).allowed, true);
  // ...and the next is blocked again (only one slot freed).
  now = 60_600;
  assert.equal(limiter.check("k", 2, 60_000).allowed, false);
});

test("format: maskPhone reveals at most the last two digits", () => {
  assert.equal(maskPhone("9812345678"), "••••78");
  assert.equal(maskPhone("+977 981-234-5678"), "••••78");
  assert.equal(maskPhone("12"), "••••");
});

test("logger: bare ip anchored, expanded keys redacted, free text scrubbed", () => {
  assert.equal(isSensitiveKey("ip"), true);
  assert.equal(isSensitiveKey("ipHash"), true);
  assert.equal(isSensitiveKey("subscriptionId"), false);
  assert.equal(isSensitiveKey("description"), false);
  assert.equal(isSensitiveKey("body"), true);
  assert.equal(isSensitiveKey("recipient"), true);
  assert.equal(isSensitiveKey("signature"), true);
  assert.equal(isSensitiveKey("sig"), true);
  assert.equal(isSensitiveKey("authToken"), true);
  assert.equal(isSensitiveKey("sessionId"), true);
  assert.equal(isSensitiveKey("requestId"), false);

  const scrubbed = scrubText("call 9812345678 or +977 9812345679, otp is 123456, see https://x.test/?sig=abc123&ok=1 mail a@b.test");
  assert.ok(!scrubbed.includes("9812345678"));
  assert.ok(!scrubbed.includes("9812345679"));
  assert.ok(!scrubbed.includes("123456"));
  assert.ok(!scrubbed.includes("sig=abc123"));
  assert.ok(!scrubbed.includes("a@b.test"));

  const result = redactObject({ note: "paid by 9812345678", count: 3 });
  assert.equal(result.count, 3);
  assert.ok(!(result.note as string).includes("9812345678"));
});

test("logger: BigInt, circular and throwing getters never throw", () => {
  const circular: Record<string, unknown> = { count: 10n };
  circular.self = circular;
  const evil: Record<string, unknown> = {};
  Object.defineProperty(evil, "boom", {
    enumerable: true,
    get() {
      throw new Error("nope");
    },
  });
  assert.doesNotThrow(() => redactObject(circular));
  assert.doesNotThrow(() => redactObject(evil));
  assert.equal(redactObject(circular).count, "10");
  assert.equal(redactObject(evil).boom, REDACTED);
});

test("storage-key: encoded traversal, drive letters and control chars rejected", () => {
  assert.doesNotThrow(() => assertSafeStorageKey("kyc/abc/photo.bin"));
  for (const key of [
    "%2e%2e/escape.bin",
    "%252e%252e%252fescape.bin",
    "C:/windows/win.ini",
    "kyc/a%00b.bin",
    "kyc\\win.bin",
    "../escape.bin",
    "/abs.bin",
  ]) {
    assert.throws(() => assertSafeStorageKey(key), /That file does not exist/);
  }
});

test("storage-key: sniffContentType reads magic bytes", () => {
  assert.equal(sniffContentType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(
    sniffContentType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    "image/png",
  );
  assert.equal(sniffContentType(new TextEncoder().encode("%PDF-1.7")), "application/pdf");
  assert.equal(
    sniffContentType(new Uint8Array([...new TextEncoder().encode("RIFF"), 0, 0, 0, 0, ...new TextEncoder().encode("WEBP")])),
    "image/webp",
  );
  assert.equal(sniffContentType(new TextEncoder().encode("GIF89a")), "image/gif");
  assert.equal(sniffContentType(new TextEncoder().encode("hello")), null);
});

test("time: nepalInstant validates calendar date and minute range", () => {
  assert.throws(() => nepalInstant("2026-02-30", 480));
  assert.throws(() => nepalInstant("2026-13-01", 480));
  assert.throws(() => nepalInstant("2026-12-03", 1440));
  assert.throws(() => nepalInstant("2026-12-03", -1));
  assert.ok(nepalInstant("2026-12-03", 480) instanceof Date);
});

test("time: slot grid needs zero seconds/ms; slotLabel formats real minutes", () => {
  const onGrid = nepalInstant("2026-12-03", 8 * 60);
  assert.equal(isOnSlotGrid(onGrid), true);
  assert.equal(isOnSlotGrid(new Date(onGrid.getTime() + 1_000)), false);
  assert.equal(isOnSlotGrid(new Date(onGrid.getTime() + 1)), false);
  const start = nepalInstant("2026-12-03", 8 * 60 + 30);
  const end = new Date(start.getTime() + 120 * 60_000);
  assert.equal(slotLabel(start, end), "8:30 AM – 10:30 AM");
});

test("crypto: empty plaintext round-trips; empty secrets never compare equal", () => {
  const secret = "test-secret-value-for-roundtrip";
  assert.equal(decryptString(encryptString("", secret), secret), "");
  assert.equal(constantTimeEqual("", ""), false);
  assert.equal(constantTimeEqual("abc", "abc"), true);
  assert.equal(constantTimeEqual("abc", "abd"), false);
  assert.equal(constantTimeEqual("abc", "abcd"), false);
});

test("totp: verifyTotpStep returns the matched step, null for a wrong code", () => {
  const secret = generateTotpSecret();
  const timestamp = 1_700_000_100_000;
  const code = totpCode(secret, { timestamp });
  const expectedStep = Math.floor(timestamp / 1000 / 30);
  assert.equal(verifyTotpStep(secret, code, timestamp), expectedStep);
  assert.equal(verifyTotpStep(secret, code, timestamp + 30_000), expectedStep);
  assert.equal(verifyTotpStep(secret, "000000", timestamp), null);
  assert.equal(verifyTotp(secret, code, { timestamp }), true);
});

test("push-crypto: non-443 ports rejected; oversized payload throws typed error", () => {
  assert.equal(isAllowedPushEndpoint("https://fcm.googleapis.com:443/wp/abc"), true);
  assert.equal(isAllowedPushEndpoint("https://fcm.googleapis.com:8443/wp/abc"), false);
  assert.equal(isAllowedPushEndpoint("https://fcm.googleapis.com:80/wp/abc"), false);

  const ua = createECDH("prime256v1");
  ua.generateKeys();
  const keys = {
    p256dh: ua.getPublicKey().toString("base64url"),
    auth: randomBytes(16).toString("base64url"),
  };
  assert.throws(() => encryptPushPayload("x".repeat(5000), keys), PushPayloadTooLargeError);
  assert.ok(encryptPushPayload("small", keys).length > 0);
});

test("client-api: 200 without a data envelope is an error result, not a cast", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ unexpected: true }), { status: 200 })) as typeof fetch;
    const missing = await getJson<{ id: string }>("/x");
    assert.equal(missing.ok, false);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ data: { id: "1" } }), { status: 200 })) as typeof fetch;
    const good = await getJson<{ id: string }>("/x");
    assert.deepEqual(good, { ok: true, data: { id: "1" } });
  } finally {
    globalThis.fetch = original;
  }
});

test("env: production requires APP_ORIGIN; cache reset seam works", () => {
  const saved = { ...process.env };
  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    delete process.env.APP_ORIGIN;
    process.env.DATABASE_URL = "postgresql://u:p@127.0.0.1:5432/test";
    process.env.AUTH_SECRET = "test-secret-at-least-32-characters-long";
    process.env.CRON_SECRET = "test-cron-secret-at-least-16-chars";
    process.env.SMS_DRIVER = "sparrow";
    process.env.SPARROW_TOKEN = "tok";
    process.env.SPARROW_SENDER_ID = "SajiloDMK";
    process.env.EMAIL_DRIVER = "resend";
    process.env.RESEND_API_KEY = "key";
    process.env.RESEND_FROM = "a@sajilodmk.example";
    __resetEnvCache();
    assert.throws(() => getEnv(), /APP_ORIGIN/);

    process.env.APP_ORIGIN = "https://sajilodmk.example";
    __resetEnvCache();
    assert.equal(getEnv().APP_ORIGIN, "https://sajilodmk.example");

    process.env.AUTH_SECRET = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    __resetEnvCache();
    assert.throws(() => getEnv(), /AUTH_SECRET/);
  } finally {
    for (const key of Object.keys(process.env)) delete process.env[key];
    Object.assign(process.env, saved);
    __resetEnvCache();
  }
});

test("whatsapp-rules: malformed inbound payloads return [] and never throw", () => {
  assert.deepEqual(parseInboundWhatsApp(null), []);
  assert.deepEqual(parseInboundWhatsApp(undefined), []);
  assert.deepEqual(parseInboundWhatsApp("x"), []);
  assert.deepEqual(parseInboundWhatsApp({ entry: [null, 42, { changes: "no" }] }), []);
  assert.deepEqual(
    parseInboundWhatsApp({ entry: [{ changes: [{ value: null }, { value: { messages: [null, { from: 1 }] } }] }] }),
    [],
  );
});
