/** Pure WhatsApp helpers: no env, no network, safe to unit test. */
import { createHmac, timingSafeEqual } from "node:crypto";

/** Returns E.164 digits for Nepal (10-digit local, 0-prefixed or 977-prefixed). */
export function toWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `977${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `977${digits.slice(1)}`;
  return digits;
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

/** Text messages only; media, reactions and status callbacks are ignored. */
export function parseInboundWhatsApp(payload: unknown): InboundWhatsApp[] {
  const out: InboundWhatsApp[] = [];
  const entries = (payload as { entry?: unknown[] } | null)?.entry;
  if (!Array.isArray(entries)) return out;

  for (const entry of entries) {
    const changes = (entry as { changes?: unknown[] }).changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const messages = (change as { value?: { messages?: unknown[] } }).value?.messages;
      if (!Array.isArray(messages)) continue;
      for (const message of messages.slice(0, 5)) {
        const row = message as {
          from?: unknown;
          id?: unknown;
          type?: unknown;
          text?: { body?: unknown };
        };
        const from = typeof row.from === "string" ? row.from : "";
        const body = row.type === "text" && typeof row.text?.body === "string" ? row.text.body : "";
        const id = typeof row.id === "string" ? row.id : "";
        if (!from || !body.trim() || !id) continue;
        out.push({ from, text: body.trim().slice(0, 1000), id });
      }
    }
  }
  return out;
}
