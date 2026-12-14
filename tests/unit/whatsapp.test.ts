import assert from "node:assert/strict";
import test from "node:test";
import { toWhatsAppPhone, whatsAppLink, whatsAppPayload, verifyWhatsAppSignature, parseInboundWhatsApp } from "../../src/lib/whatsapp-rules.ts";
import { createHmac } from "node:crypto";

test("Nepali numbers become E.164 digits", () => {
  assert.equal(toWhatsAppPhone("9812345678"), "9779812345678");
  assert.equal(toWhatsAppPhone("09812345678"), "9779812345678");
  assert.equal(toWhatsAppPhone("+977 981-234-5678"), "9779812345678");
  assert.equal(toWhatsAppPhone("9779812345678"), "9779812345678");
});

test("invalid/short/foreign numbers pass through digit-stripped (current impl behavior)", () => {
  // TODO(src): toWhatsAppPhone does not validate length/prefix beyond the
  // Nepali cases above; garbage reaches the payload/link as-is. Recorded
  // here so a future validation fix updates this test deliberately.
  assert.equal(toWhatsAppPhone(""), "");
  assert.equal(toWhatsAppPhone("abc"), "");
  assert.equal(toWhatsAppPhone("123"), "123");
  assert.equal(toWhatsAppPhone("+1 555 123 4567"), "15551234567");
  assert.equal(toWhatsAppPhone("+977123"), "977123");
});

test("text payload is a WhatsApp text message", () => {
  assert.deepEqual(whatsAppPayload({ to: "9812345678", body: "Namaste" }), {
    messaging_product: "whatsapp",
    to: "9779812345678",
    type: "text",
    text: { body: "Namaste", preview_url: false },
  });
});

test("template payload carries the body as one variable", () => {
  const payload = whatsAppPayload({
    to: "9812345678",
    body: "Booking SD-1 confirmed",
    templateName: "booking_update",
    templateLang: "ne",
  }) as {
    type: string;
    template: { name: string; language: { code: string }; components: unknown[] };
  };
  assert.equal(payload.type, "template");
  assert.equal(payload.template.name, "booking_update");
  assert.equal(payload.template.language.code, "ne");
  assert.equal(payload.template.components.length, 1);
});

test("click-to-chat links encode the text", () => {
  assert.equal(
    whatsAppLink("9812345678", "Help & booking"),
    "https://wa.me/9779812345678?text=Help%20%26%20booking",
  );
});

test("inbound replies must carry a valid app-secret signature", () => {
  const body = '{"entry":[]}';
  const secret = "test-app-secret-123456";
  const good = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
  assert.equal(verifyWhatsAppSignature(body, good, secret), true);
  assert.equal(verifyWhatsAppSignature(body + " ", good, secret), false);
  assert.equal(verifyWhatsAppSignature(body, null, secret), false);
  assert.equal(verifyWhatsAppSignature(body, "sha1=abc", secret), false);
});

test("only text messages with a sender are stored", () => {
  const payload = {
    entry: [
      {
        changes: [
          {
            value: {
              messages: [
                { from: "9779812345678", id: "wamid.1", type: "text", text: { body: "  Hello " } },
                { from: "9779812345678", id: "wamid.2", type: "image", image: { id: "x" } },
                { from: "", id: "wamid.3", type: "text", text: { body: "no sender" } },
              ],
            },
          },
        ],
      },
    ],
  };
  assert.deepEqual(parseInboundWhatsApp(payload), [
    { from: "9779812345678", text: "Hello", id: "wamid.1" },
  ]);
  assert.deepEqual(parseInboundWhatsApp(null), []);
});
