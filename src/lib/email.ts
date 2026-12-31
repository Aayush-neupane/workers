import { getEnv } from "@/lib/env";

export type EmailMessage = { to: string; subject: string; text: string };

export interface EmailDriver {
  send(message: EmailMessage): Promise<void>;
}

/** Dev/staging driver: logs only the event and a masked recipient. */
export class ConsoleEmailDriver implements EmailDriver {
  async send(message: EmailMessage): Promise<void> {
    // Runtime env: a production build run with NODE_ENV=development (demo)
    // still refuses to pretend it sent email from a real production process.
    if (getEnv().NODE_ENV === "production") {
      throw new Error("Console email driver must not run in production");
    }
    const masked = `${message.to.slice(0, 2)}***@${message.to.split("@")[1] ?? ""}`;
    process.stdout.write(
      `${JSON.stringify({ level: "info", event: "email.console", to: masked, subject: message.subject })}\n`,
    );
  }
}

export class ResendEmailDriver implements EmailDriver {
  private readonly key: string;
  private readonly from: string;

  constructor(key: string, from: string) {
    this.key = key;
    this.from = from;
  }

  async send(message: EmailMessage): Promise<void> {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: {
        authorization: `Bearer ${this.key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
      }),
    });
    await response.body?.cancel().catch(() => undefined);
    if (!response.ok) throw new Error(`Email failed with status ${response.status}`);
  }
}

export function getEmailDriver(): EmailDriver {
  const env = getEnv();
  if (env.EMAIL_DRIVER === "resend") {
    if (!env.RESEND_API_KEY || !env.RESEND_FROM) {
      throw new Error("Resend is selected but RESEND_API_KEY or RESEND_FROM is missing");
    }
    return new ResendEmailDriver(env.RESEND_API_KEY, env.RESEND_FROM);
  }
  return new ConsoleEmailDriver();
}
