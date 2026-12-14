/** Pure WhatsApp helpers: no env, no network, safe to unit test. */
import { createHmac, timingSafeEqual } from "node:crypto";

/** Returns E.164 digits for Nepal (10-digit local, 0-prefixed or 977-prefixed). */
export function toWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `977${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `977${digits.slice(1)}`;
  return digits;
}

/** First standalone 6-digit group in a message body (the OTP SMS text). */
export function extractOtpCode(body: string): string | null {
  return body.match(/(?<!\d)\d{6}(?!\d)/)?.[0] ?? null;
}

export type WhatsAppMessage = {
  to: string;
  body: string;
  templateName?: string;
  templateLang?: string;
};

/** Meta Cloud API payload. Templates carry the whole body as one variable. */
export function whatsAppPayload(message: WhatsAppMessage): Record<string, unknown> {
  const to = toWhatsAppPhone(message.to);
  if (message.templateName) {
    return {
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: message.templateName,
        language: { code: message.templateLang ?? "en" },
        components: [
          { type: "body", parameters: [{ type: "text", text: message.body }] },
        ],
      },
    };
  }
  return {
    messaging_product: "whatsapp",
    to,
    type: "text",
    text: { body: message.body, preview_url: false },
  };
}

/** Click-to-chat link for support and sharing. */
export function whatsAppLink(phone: string, text?: string): string {
  const base = `https://wa.me/${toWhatsAppPhone(phone)}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/** Meta signs the raw request body with the app secret (X-Hub-Signature-256). */
export function verifyWhatsAppSignature(
  rawBody: string,
  signature: string | null,
  appSecret: string,
): boolean {
  if (!signature?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const received = signature.slice("sha256=".length);
  if (!/^[0-9a-f]{64}$/i.test(received)) return false;
  return timingSafeEqual(Buffer.from(received, "hex"), Buffer.from(expected, "hex"));
}

export type InboundWhatsApp = { from: string; text: string; id: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Text messages only; media, reactions and status callbacks are ignored. */
export function parseInboundWhatsApp(payload: unknown): InboundWhatsApp[] {
  const out: InboundWhatsApp[] = [];
  try {
    if (!isRecord(payload) || !Array.isArray(payload.entry)) return out;

    for (const entry of payload.entry) {
      if (!isRecord(entry) || !Array.isArray(entry.changes)) continue;
      for (const change of entry.changes) {
        if (!isRecord(change) || !isRecord(change.value) || !Array.isArray(change.value.messages)) {
          continue;
        }
        for (const message of change.value.messages.slice(0, 5)) {
          if (!isRecord(message)) continue;
          const from = typeof message.from === "string" ? message.from : "";
          const text = isRecord(message.text) ? message.text : null;
          const body =
            message.type === "text" && text && typeof text.body === "string" ? text.body : "";
          const id = typeof message.id === "string" ? message.id : "";
          if (!from || !body.trim() || !id) continue;
          out.push({ from, text: body.trim().slice(0, 1000), id });
        }
      }
    }
  } catch {
    return out;
  }
  return out;
}
