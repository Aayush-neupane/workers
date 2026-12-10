/** Pure WhatsApp helpers: no env, no network, safe to unit test. */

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
