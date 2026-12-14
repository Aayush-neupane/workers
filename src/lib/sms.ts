import { AppError } from "./errors";
import { getEnv } from "./env";

export type SmsMessage = { to: string; body: string };

export interface SmsDriver {
  send(message: SmsMessage): Promise<void>;
}

/**
 * Development/staging driver. The OTP is written to the server log so a
 * developer can sign in; this never runs in production, and responses never
 * contain the code.
 */
export class ConsoleSmsDriver implements SmsDriver {
  async send(message: SmsMessage): Promise<void> {
    if (getEnv().NODE_ENV === "production") {
      throw new AppError(
        "INTERNAL",
        "Console SMS driver must not run in production (set SMS_DRIVER=sparrow with SPARROW_TOKEN/SPARROW_SENDER_ID).",
        503,
      );
    }
    const masked = `${message.to.slice(0, 3)}****${message.to.slice(-2)}`;
    process.stdout.write(
      `${JSON.stringify({ level: "info", event: "sms.console", to: masked, body: message.body })}\n`,
    );
  }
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
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await fetch("https://api.sparrowsms.com/v2/sms/", {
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

      if (response.ok) return;
      lastStatus = response.status;
    }
    throw new AppError("INTERNAL", `Sparrow SMS failed with status ${lastStatus}`, 503);
  }
}

export function getSmsDriver(): SmsDriver {
  const env = getEnv();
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
