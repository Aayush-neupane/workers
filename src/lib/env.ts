import { z } from "zod";

/**
 * Environment contract. Parsed lazily so a build without runtime secrets
 * still compiles, but a misconfigured server fails fast on first use.
 */

function isBlank(value: string | undefined): boolean {
  return !value || !value.trim();
}

/** Whitespace-only or a single repeated character carries no entropy. */
function isWeakSecret(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length === 0 || /^(.)\1*$/s.test(trimmed);
}

function base64UrlDecodedLength(value: string): number {
  if (!/^[A-Za-z0-9_-]+$/.test(value) || typeof Buffer === "undefined") return -1;
  try {
    return Buffer.from(value, "base64url").length;
  } catch {
    return -1;
  }
}

function isAbsolutePath(value: string): boolean {
  return value.startsWith("/") || /^[a-zA-Z]:[\\/]/.test(value);
}

function isUnderPublicDir(value: string): boolean {
  const normalized = value.replace(/\\/g, "/").replace(/\/+$/, "");
  let publicRoot = "";
  try {
    const cwd = typeof process !== "undefined" ? process.cwd() : "";
    if (cwd) publicRoot = `${cwd.replace(/\\/g, "/").replace(/\/+$/, "")}/public`;
  } catch {
    publicRoot = "";
  }
  if (publicRoot) return normalized === publicRoot || normalized.startsWith(`${publicRoot}/`);
  return normalized.split("/").includes("public");
}

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // Defaulted for local dev only; superRefine requires an explicit value in
  // production (presence is checked against process.env there).
  APP_ORIGIN: z.string().url().default("http://localhost:3001"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DATABASE_URL_DIRECT: z.string().min(1).optional(),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  SMS_DRIVER: z.enum(["console", "sparrow", "whatsapp"]).default("console"),
  SPARROW_TOKEN: z.string().optional(),
  SPARROW_SENDER_ID: z.string().optional(),
  EMAIL_DRIVER: z.enum(["console", "resend"]).default("console"),
  STORAGE_DRIVER: z.enum(["local", "r2"]).default("local"),
  STORAGE_DIR: z.string().optional(),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_BUCKET: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  PAYMENT_DRIVER: z.enum(["disabled", "hmac", "live"]).default("disabled"),
  ESEWA_ENV: z.enum(["sandbox", "live"]).default("sandbox"),
  ESEWA_PRODUCT_CODE: z.string().optional(),
  ESEWA_SECRET_KEY: z.string().optional(),
  KHALTI_ENV: z.enum(["sandbox", "live"]).default("sandbox"),
  KHALTI_SECRET_KEY: z.string().optional(),
  PAYMENT_WEBHOOK_SECRET: z.string().min(16).optional(),
  PAYMENT_CHECKOUT_URL: z.string().url().optional().or(z.literal("")),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM: z.string().optional(),
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().optional(),
  CRON_SECRET: z.string().min(16, "CRON_SECRET must be at least 16 characters").optional(),
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_API_VERSION: z.string().optional(),
  WHATSAPP_TEMPLATE_NAME: z.string().optional(),
  WHATSAPP_TEMPLATE_LANG: z.string().optional(),
  WHATSAPP_OTP_TEMPLATE_NAME: z.string().optional(),
  WHATSAPP_APP_SECRET: z.string().min(16).optional(),
  WHATSAPP_VERIFY_TOKEN: z.string().min(8).optional(),
  NEXT_PUBLIC_SUPPORT_PHONE: z.string().optional(),
  APP_VERSION: z.string().default("0.1.0"),
  // Local-only account switcher for the seeded customer, pro and admin. Off by
  // default; the page and route answer 404 unless this is exactly "1", and it
  // must never be set on a deployment.
  DEV_LOGIN: z.enum(["0", "1"]).default("0"),
}).superRefine((value, ctx) => {
  const production = value.NODE_ENV === "production";
  const issue = (path: string, message: string) =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });

  if (production && !process.env.APP_ORIGIN?.trim()) {
    issue("APP_ORIGIN", "APP_ORIGIN is required in production (no localhost default).");
  }

  if (isWeakSecret(value.AUTH_SECRET)) {
    issue("AUTH_SECRET", "AUTH_SECRET must not be whitespace-only or a single repeated character.");
  }

  // Cron is the only caller of the jobs routes; without a secret in production
  // every scheduled job would run unauthenticated. Fail at boot, not at 3am.
  if (value.CRON_SECRET && isWeakSecret(value.CRON_SECRET)) {
    issue("CRON_SECRET", "CRON_SECRET must not be whitespace-only or a single repeated character.");
  }
  if (production && !value.CRON_SECRET) {
    issue("CRON_SECRET", "CRON_SECRET is required in production and must be at least 16 characters.");
  }

  if (production && value.DEV_LOGIN === "1") {
    issue("DEV_LOGIN", "DEV_LOGIN must not be enabled in production.");
  }

  if (value.STORAGE_DRIVER === "r2") {
    for (const name of ["R2_ACCOUNT_ID", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"] as const) {
      if (isBlank(value[name])) issue(name, `${name} is required when STORAGE_DRIVER=r2.`);
    }
  }

  if (value.PAYMENT_DRIVER === "hmac") {
    if (isBlank(value.PAYMENT_WEBHOOK_SECRET)) {
      issue("PAYMENT_WEBHOOK_SECRET", "PAYMENT_WEBHOOK_SECRET is required when PAYMENT_DRIVER=hmac.");
    }
    let checkoutOk = false;
    if (!isBlank(value.PAYMENT_CHECKOUT_URL)) {
      try {
        checkoutOk = new URL(value.PAYMENT_CHECKOUT_URL as string).protocol === "https:";
      } catch {
        checkoutOk = false;
      }
    }
    if (!checkoutOk) {
      issue("PAYMENT_CHECKOUT_URL", "PAYMENT_CHECKOUT_URL must be an https URL when PAYMENT_DRIVER=hmac.");
    }
  }

  if (production) {
    if (value.SMS_DRIVER === "console") {
      issue("SMS_DRIVER", "SMS_DRIVER must be sparrow or whatsapp in production (console is local-only).");
    } else if (
      value.SMS_DRIVER === "sparrow" &&
      (isBlank(value.SPARROW_TOKEN) || isBlank(value.SPARROW_SENDER_ID))
    ) {
      issue("SPARROW_TOKEN", "SPARROW_TOKEN and SPARROW_SENDER_ID are required in production.");
    } else if (
      value.SMS_DRIVER === "whatsapp" &&
      (isBlank(value.WHATSAPP_TOKEN) ||
        isBlank(value.WHATSAPP_PHONE_NUMBER_ID) ||
        isBlank(value.WHATSAPP_OTP_TEMPLATE_NAME))
    ) {
      issue(
        "WHATSAPP_TOKEN",
        "WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_OTP_TEMPLATE_NAME are required in production with SMS_DRIVER=whatsapp.",
      );
    }
    if (value.EMAIL_DRIVER === "console") {
      issue("EMAIL_DRIVER", "EMAIL_DRIVER must be resend in production.");
    } else if (isBlank(value.RESEND_API_KEY) || isBlank(value.RESEND_FROM)) {
      issue("RESEND_API_KEY", "RESEND_API_KEY and RESEND_FROM are required in production.");
    }
  }

  const vapid = {
    VAPID_PUBLIC_KEY: value.VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: value.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: value.VAPID_SUBJECT,
  } as const;
  const present = Object.entries(vapid).filter(([, v]) => !isBlank(v));
  if (present.length > 0 && present.length < 3) {
    issue("VAPID_PUBLIC_KEY", "VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT must be set together.");
  }
  if (!isBlank(value.VAPID_PUBLIC_KEY) && base64UrlDecodedLength(value.VAPID_PUBLIC_KEY as string) !== 65) {
    issue("VAPID_PUBLIC_KEY", "VAPID_PUBLIC_KEY must be a 65-byte uncompressed EC point (base64url).");
  }
  if (!isBlank(value.VAPID_PRIVATE_KEY) && base64UrlDecodedLength(value.VAPID_PRIVATE_KEY as string) !== 32) {
    issue("VAPID_PRIVATE_KEY", "VAPID_PRIVATE_KEY must be a 32-byte EC private key (base64url).");
  }
  if (!isBlank(value.VAPID_SUBJECT)) {
    const subject = (value.VAPID_SUBJECT as string).trim();
    let ok = subject.startsWith("mailto:");
    if (!ok) {
      try {
        ok = new URL(subject).protocol === "https:";
      } catch {
        ok = false;
      }
    }
    if (!ok) issue("VAPID_SUBJECT", "VAPID_SUBJECT must be a mailto: or https: contact.");
  }

  if (!isBlank(value.STORAGE_DIR)) {
    const dir = (value.STORAGE_DIR as string).trim();
    if (!isAbsolutePath(dir)) {
      issue("STORAGE_DIR", "STORAGE_DIR must be an absolute path.");
    } else if (isUnderPublicDir(dir)) {
      issue("STORAGE_DIR", "STORAGE_DIR must not be under public/ (uploads are never public).");
    }
  }

  if (!isBlank(value.NEXT_PUBLIC_SUPPORT_PHONE)) {
    const cleaned = (value.NEXT_PUBLIC_SUPPORT_PHONE as string).replace(/[\s-]/g, "");
    if (!/^(\+977|977)?\d{10}$/.test(cleaned)) {
      issue("NEXT_PUBLIC_SUPPORT_PHONE", "NEXT_PUBLIC_SUPPORT_PHONE must be a 10-digit Nepali number, optionally +977-prefixed.");
    }
  }
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

/** Test seam: drop the cached parse so a test can change process.env. */
export function __resetEnvCache(): void {
  cached = null;
}

export function getEnv(): Env {
  if (cached) return cached;

  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const fields = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment: ${fields}`);
  }

  cached = parsed.data;
  return cached;
}
