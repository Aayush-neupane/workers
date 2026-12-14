import { AppError } from "./errors";
import { getEnv } from "./env";
import { getWhatsAppDriver } from "./whatsapp";
import { extractOtpCode } from "./whatsapp-rules";

export type SmsMessage = { to: string; body: string };

export interface SmsDriver {
  send(message: SmsMessage): Promise<void>;
}

/**
 * Local/staging driver. This never runs in production. The body (which
 * carries the OTP) is written only for NODE_ENV=development — the local
 * terminal of the developer running the server; in every other non-prod
 * environment only event, masked recipient and length are logged, because
 * staging logs may be shipped/retained.
 */
export class ConsoleSmsDriver implements SmsDriver {
  async send(message: SmsMessage): Promise<void> {
    const env = getEnv();
    if (env.NODE_ENV === "production") {
      throw new AppError(
        "INTERNAL",
        "Console SMS driver must not run in production (set SMS_DRIVER=sparrow with SPARROW_TOKEN/SPARROW_SENDER_ID).",
        503,
      );
    }
    const masked = `${message.to.slice(0, 3)}****${message.to.slice(-2)}`;
    process.stdout.write(
      `${JSON.stringify({
        level: "info",
        event: "sms.console",
        to: masked,
        length: message.body.length,
        ...(env.NODE_ENV === "development" ? { body: message.body } : {}),
      })}\n`,
    );
  }
}

const SPARROW_MAX_ATTEMPTS = 3;
const SPARROW_BACKOFF_MS = [250, 750] as const;

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

/** Sparrow SMS (Nepal). Credentials come from the environment only. */
export class SparrowSmsDriver implements SmsDriver {
  private readonly token: string;
  private readonly senderId: string;

  constructor(token: string, senderId: string) {
    this.token = token;
    this.senderId = senderId;
  }

  async send(message: SmsMessage): Promise<void> {
    let lastStatus = 0;
    for (let attempt = 0; attempt < SPARROW_MAX_ATTEMPTS; attempt += 1) {
      let response: Response;
      try {
        response = await fetch("https://api.sparrowsms.com/v2/sms/", {
          method: "POST",
          signal: AbortSignal.timeout(10_000),
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            token: this.token,
            from: this.senderId,
            to: message.to,
            text: message.body,
          }),
        });
      } catch {
        // Network / timeout: retryable provider error, details not leaked.
        lastStatus = 0;
        if (attempt < SPARROW_MAX_ATTEMPTS - 1) {
          await new Promise((resolve) => setTimeout(resolve, SPARROW_BACKOFF_MS[attempt]));
          continue;
        }
        break;
      }

      await response.body?.cancel().catch(() => undefined);
      if (response.ok) return;
      lastStatus = response.status;
      if (!isRetryableStatus(response.status)) break;
      if (attempt < SPARROW_MAX_ATTEMPTS - 1) {
        await new Promise((resolve) => setTimeout(resolve, SPARROW_BACKOFF_MS[attempt]));
      }
    }
    throw new AppError(
      "INTERNAL",
      lastStatus ? `Sparrow SMS failed with status ${lastStatus}` : "Sparrow SMS failed",
      503,
    );
  }
}

/**
 * OTP via an approved WhatsApp authentication template whose single body
 * parameter is the 6-digit code (extracted from the standard SMS text).
 * Requires a Meta-approved template; provider failures surface as neutral
 * OTP send failures to the caller.
 */
class WhatsAppSmsDriver implements SmsDriver {
  async send(message: SmsMessage): Promise<void> {
    const env = getEnv();
    const templateName = env.WHATSAPP_OTP_TEMPLATE_NAME?.trim();
    if (!templateName) {
      throw new AppError(
        "INTERNAL",
        "SMS_DRIVER=whatsapp needs WHATSAPP_OTP_TEMPLATE_NAME.",
        503,
      );
    }
    const code = extractOtpCode(message.body);
    if (!code) {
      throw new AppError("INTERNAL", "OTP code not found in message body.", 503);
    }
    await getWhatsAppDriver().send({
      to: message.to,
      body: code,
      templateName,
      templateLang: env.WHATSAPP_TEMPLATE_LANG?.trim() || "en",
    });
  }
}

export function getSmsDriver(): SmsDriver {
  const env = getEnv();
  if (env.SMS_DRIVER === "whatsapp") {
    return new WhatsAppSmsDriver();
  }
  if (env.SMS_DRIVER === "sparrow") {
    if (!env.SPARROW_TOKEN || !env.SPARROW_SENDER_ID) {
      throw new AppError(
        "INTERNAL",
        "SMS_DRIVER=sparrow needs SPARROW_TOKEN and SPARROW_SENDER_ID.",
        503,
      );
    }
    return new SparrowSmsDriver(env.SPARROW_TOKEN, env.SPARROW_SENDER_ID);
  }

  return new ConsoleSmsDriver();
}

export const otpMessage = (code: string) =>
  `Sajilo DMK: your code is ${code}. It expires in 5 minutes. Do not share it.`;
