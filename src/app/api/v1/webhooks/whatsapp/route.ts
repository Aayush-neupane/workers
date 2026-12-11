import { recordInboundWhatsApp } from "@/features/support/inbound";
import { getEnv } from "@/lib/env";
import { handleRouteError, ok } from "@/lib/api";
import { parseInboundWhatsApp, verifyWhatsAppSignature } from "@/lib/whatsapp-rules";

export const dynamic = "force-dynamic";

/** Meta webhook verification handshake. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = getEnv().WHATSAPP_VERIFY_TOKEN;
  const challenge = url.searchParams.get("hub.challenge") ?? "";

  if (
    token &&
    url.searchParams.get("hub.mode") === "subscribe" &&
    url.searchParams.get("hub.verify_token") === token
  ) {
    return new Response(challenge, { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

/**
 * Inbound customer replies. The signature is checked against the raw body, so
 * this route never trusts the parsed JSON. Always answers 200 for a valid
 * signature: a non-200 makes Meta retry the same batch.
 */
export async function POST(request: Request) {
  try {
    const secret = getEnv().WHATSAPP_APP_SECRET;
    if (!secret) {
      return new Response("WhatsApp inbound is not configured", { status: 503 });
    }

    const raw = await request.text();
    const signature = request.headers.get("x-hub-signature-256");
    if (!verifyWhatsAppSignature(raw, signature, secret)) {
      return new Response("Invalid signature", { status: 401 });
    }

    let payload: unknown = null;
    try {
      payload = JSON.parse(raw);
    } catch {
      return new Response("Invalid payload", { status: 400 });
    }

    let stored = 0;
    for (const message of parseInboundWhatsApp(payload)) {
      if (await recordInboundWhatsApp(message)) stored += 1;
    }
    return ok({ stored });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
