import "server-only";
import { whatsAppPayload, type WhatsAppMessage } from "./whatsapp-rules";

export type WhatsAppDriver = {
  send(message: WhatsAppMessage): Promise<void>;
};

export function isWhatsAppConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

class CloudWhatsAppDriver implements WhatsAppDriver {
  private readonly token: string;
  private readonly phoneNumberId: string;

  constructor(token: string, phoneNumberId: string) {
    this.token = token;
    this.phoneNumberId = phoneNumberId;
  }

  async send(message: WhatsAppMessage): Promise<void> {
    const version = process.env.WHATSAPP_API_VERSION ?? "v23.0";
    const response = await fetch(
      `https://graph.facebook.com/${version}/${this.phoneNumberId}/messages`,
      {
        method: "POST",
        signal: AbortSignal.timeout(10_000),
        headers: {
          authorization: `Bearer ${this.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(whatsAppPayload(message)),
      },
    );

    if (!response.ok) {
      // Never log the recipient or body; status is enough to retry.
      throw new Error(`WhatsApp Cloud API failed with status ${response.status}`);
    }
  }
}

export function getWhatsAppDriver(): WhatsAppDriver {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) {
    throw new Error("WhatsApp is not configured");
  }
  return new CloudWhatsAppDriver(token, phoneNumberId);
}

/** WhatsApp when credentials exist; SMS otherwise. */
export function preferredMessageChannel(): "WHATSAPP" | "SMS" {
  return isWhatsAppConfigured() ? "WHATSAPP" : "SMS";
}

export function templateFor(): { name?: string; lang?: string } {
  return {
    name: process.env.WHATSAPP_TEMPLATE_NAME || undefined,
    lang: process.env.WHATSAPP_TEMPLATE_LANG || undefined,
  };
}
