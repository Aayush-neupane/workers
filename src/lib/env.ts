import { z } from "zod";

/**
 * Environment contract. Parsed lazily so a build without runtime secrets
 * still compiles, but a misconfigured server fails fast on first use.
 */
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ORIGIN: z.string().url().default("http://localhost:3001"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DATABASE_URL_DIRECT: z.string().min(1).optional(),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  SMS_DRIVER: z.enum(["console", "sparrow"]).default("console"),
  SPARROW_TOKEN: z.string().optional(),
  SPARROW_SENDER_ID: z.string().optional(),
  EMAIL_DRIVER: z.enum(["console", "resend"]).default("console"),
  STORAGE_DRIVER: z.enum(["local", "r2"]).default("local"),
  PAYMENT_DRIVER: z.enum(["disabled", "hmac"]).default("disabled"),
  PAYMENT_WEBHOOK_SECRET: z.string().min(16).optional(),
  PAYMENT_CHECKOUT_URL: z.string().url().optional().or(z.literal("")),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM: z.string().optional(),
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().optional(),
  CRON_SECRET: z.string().min(16, "CRON_SECRET must be at least 16 characters").optional(),
  WHATSAPP_APP_SECRET: z.string().min(16).optional(),
  WHATSAPP_VERIFY_TOKEN: z.string().min(8).optional(),
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  SENTRY_DSN: z.string().url().optional().or(z.literal("")),
  APP_VERSION: z.string().default("0.1.0"),
  // Local-only account switcher for the seeded customer, pro and admin. Off by
  // default; the page and route answer 404 unless this is exactly "1", and it
  // must never be set on a deployment.
  DEV_LOGIN: z.enum(["0", "1"]).default("0"),
}).superRefine((value, ctx) => {
  // Cron is the only caller of the jobs routes; without a secret in production
  // every scheduled job would run unauthenticated. Fail at boot, not at 3am.
  if (value.NODE_ENV === "production" && !value.CRON_SECRET) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["CRON_SECRET"],
      message: "CRON_SECRET is required in production and must be at least 16 characters.",
    });
  }
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

export function getEnv(): Env {
  if (cached) return cached;

  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const fields = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment: ${fields}`);
  }

  if (parsed.data.STORAGE_DRIVER === "r2") {
    throw new Error("Invalid environment: STORAGE_DRIVER=r2 is not implemented yet; use local.");
  }

  cached = parsed.data;
  return cached;
}
