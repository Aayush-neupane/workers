import { createPrivateKey, sign } from "node:crypto";
import { getEnv } from "@/lib/env";
import { getPrisma } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { encryptPushPayload, isAllowedPushEndpoint } from "@/lib/push-crypto";

const logger = createLogger();

export type PushPayload = {
  type: string;
  title: string;
  body: string;
  href: string;
};



function b64u(value: Buffer): string {
  return value.toString("base64url");
}

function fromB64u(value: string): Buffer {
  return Buffer.from(value, "base64url");
}

function vapidAuthorization(endpoint: string): string | null {
  const env = getEnv();
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) return null;

  const header = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = b64u(
    Buffer.from(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: env.VAPID_SUBJECT,
      }),
    ),
  );

  const key = createPrivateKey({
    key: fromB64u(env.VAPID_PRIVATE_KEY),
    format: "der",
    type: "pkcs8",
  });
  const signature = sign("sha256", Buffer.from(`${header}.${payload}`), {
    key,
    dsaEncoding: "ieee-p1363",
  });

  return `vapid t=${header}.${payload}.${b64u(signature)}, k=${env.VAPID_PUBLIC_KEY}`;
}

export function pushIsConfigured(): boolean {
  const env = getEnv();
  return Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT);
}

export function vapidPublicKey(): string | null {
  return getEnv().VAPID_PUBLIC_KEY ?? null;
}

/** Best-effort push. Failures never break the domain action that triggered them. */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  if (!pushIsConfigured()) return;

  const subscriptions = await getPrisma().pushSubscription.findMany({
    where: { userId, revokedAt: null },
    select: { id: true, endpoint: true, p256dh: true, auth: true },
  });

  for (const subscription of subscriptions) {
    if (!isAllowedPushEndpoint(subscription.endpoint)) {
      logger.warn("push.endpoint_rejected", { subscriptionId: subscription.id });
      continue;
    }
    try {
      const authorization = vapidAuthorization(subscription.endpoint);
      if (!authorization) continue;

      const response = await fetch(subscription.endpoint, {
        method: "POST",
        signal: AbortSignal.timeout(10_000),
        headers: {
          TTL: "3600",
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          Authorization: authorization,
        },
        body: new Uint8Array(encryptPushPayload(JSON.stringify(payload), subscription)),
      });

      if (response.status === 404 || response.status === 410) {
        await getPrisma().pushSubscription.update({
          where: { id: subscription.id },
          data: { revokedAt: new Date() },
        });
      } else if (!response.ok) {
        logger.warn("push.failed", { status: response.status });
      }
    } catch {
      logger.warn("push.failed", { status: 0 });
    }
  }
}
