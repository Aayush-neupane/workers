import "server-only";
import { getEnv } from "@/lib/env";
import { whatsAppPayload, type WhatsAppMessage } from "./whatsapp-rules";

export type WhatsAppDriver = {
  send(message: WhatsAppMessage): Promise<void>;
};

export function isWhatsAppConfigured(): boolean {
  const env = getEnv();
  return Boolean(env.WHATSAPP_TOKEN?.trim() && env.WHATSAPP_PHONE_NUMBER_ID?.trim());
}

class CloudWhatsAppDriver implements WhatsAppDriver {
  private readonly token: string;
  private readonly phoneNumberId: string;

  constructor(token: string, phoneNumberId: string) {
    this.token = token;
    this.phoneNumberId = phoneNumberId;
  }

  async send(message: WhatsAppMessage): Promise<void> {
    const version = encodeURIComponent(getEnv().WHATSAPP_API_VERSION?.trim() || "v23.0");
    const response = await fetch(
      `https://graph.facebook.com/${version}/${encodeURIComponent(this.phoneNumberId)}/messages`,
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
    await response.body?.cancel().catch(() => undefined);

    if (!response.ok) {
      // Never log the recipient or body; status is enough to retry.
      throw new Error(`WhatsApp Cloud API failed with status ${response.status}`);
    }
  }
}

export function getWhatsAppDriver(): WhatsAppDriver {
  const env = getEnv();
  const token = env.WHATSAPP_TOKEN?.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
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
  const env = getEnv();
  return {
    name: env.WHATSAPP_TEMPLATE_NAME?.trim() || undefined,
    lang: env.WHATSAPP_TEMPLATE_LANG?.trim() || undefined,
  };
}
