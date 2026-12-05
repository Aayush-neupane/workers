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
    if (process.env.NODE_ENV === "production") {
      throw new Error("Console SMS driver must not run in production");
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

    if (!response.ok) {
      throw new Error(`Sparrow SMS failed with status ${response.status}`);
    }
  }
}

export function getSmsDriver(): SmsDriver {
  if (process.env.SMS_DRIVER === "sparrow") {
    const token = process.env.SPARROW_TOKEN;
    const senderId = process.env.SPARROW_SENDER_ID;
    if (!token || !senderId) {
      throw new Error("Sparrow SMS is selected but SPARROW_TOKEN or SPARROW_SENDER_ID is missing");
    }
    return new SparrowSmsDriver(token, senderId);
  }

  return new ConsoleSmsDriver();
}

export const otpMessage = (code: string) =>
  `Sajilo Damak: your code is ${code}. It expires in 5 minutes. Do not share it.`;
