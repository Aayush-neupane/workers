import assert from "node:assert/strict";
import test from "node:test";
import { extractOtpCode, whatsAppPayload } from "../../src/lib/whatsapp-rules.ts";

test("extracts the 6-digit code from the standard OTP SMS text", () => {
  assert.equal(
    extractOtpCode("Sajilo DMK: your code is 550579. It expires in 5 minutes. Do not share it."),
    "550579",
  );
  assert.equal(extractOtpCode("code 060807."), "060807");
});

test("returns null when no standalone 6-digit code exists", () => {
  assert.equal(extractOtpCode("no digits here"), null);
  assert.equal(extractOtpCode("short 12345 code"), null);
  assert.equal(extractOtpCode("long 1234567 number"), null);
});

test("OTP template payload carries the code as the single body parameter", () => {
  const payload = whatsAppPayload({
    to: "9812345678",
    body: "550579",
    templateName: "sajilo_otp",
    templateLang: "en",
  });
  assert.equal(payload.to, "9779812345678");
  assert.equal(payload.type, "template");
  assert.deepEqual(payload.template, {
    name: "sajilo_otp",
    language: { code: "en" },
    components: [{ type: "body", parameters: [{ type: "text", text: "550579" }] }],
  });
});
