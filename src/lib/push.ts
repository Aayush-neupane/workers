import { getEnv } from "@/lib/env";
import { getPrisma } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import {
  encryptPushPayload,
  isAllowedPushEndpoint,
  vapidAuthorizationHeader,
} from "@/lib/push-crypto";

const logger = createLogger();

export type PushPayload = {
  type: string;
  title: string;
  body: string;
  href: string;
};



function vapidAuthorization(endpoint: string): string | null {
  const env = getEnv();
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) return null;
  return vapidAuthorizationHeader({
    endpoint,
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
    subject: env.VAPID_SUBJECT,
  });
}

export function pushIsConfigured(): boolean {
  const env = getEnv();
  return Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT);
}

export function vapidPublicKey(): string | null {
  return getEnv().VAPID_PUBLIC_KEY ?? null;
}

let configErrorLogged = false;

/** Best-effort push. Failures never break the domain action that triggered them. */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  try {
    let configured = false;
    try {
      configured = pushIsConfigured();
    } catch (error) {
      if (!configErrorLogged) {
        configErrorLogged = true;
        logger.warn("push.not_configured", { error });
      }
      return;
    }
    if (!configured) {
      if (!configErrorLogged) {
        configErrorLogged = true;
        logger.warn("push.not_configured", {});
      }
      return;
    }

    const subscriptions = await getPrisma().pushSubscription.findMany({
      where: { userId, revokedAt: null },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
      take: 10,
    });

    const sendOne = async (subscription: (typeof subscriptions)[number]) => {
      if (!isAllowedPushEndpoint(subscription.endpoint)) {
        logger.warn("push.endpoint_rejected", { subscriptionId: subscription.id });
        return;
      }
      try {
        const authorization = vapidAuthorization(subscription.endpoint);
        if (!authorization) return;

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
        await response.body?.cancel().catch(() => undefined);

        if (response.status === 404 || response.status === 410) {
          await getPrisma().pushSubscription.update({
            where: { id: subscription.id },
            data: { revokedAt: new Date() },
          });
        } else if (!response.ok) {
          logger.warn("push.failed", { status: response.status });
        }
      } catch (error) {
        logger.warn("push.failed", { status: 0, error });
      }
    };

    // Bounded fan-out: at most 3 sends in flight.
    for (let i = 0; i < subscriptions.length; i += 3) {
      await Promise.all(subscriptions.slice(i, i + 3).map(sendOne));
    }
  } catch (error) {
    logger.warn("push.failed", { status: 0, error });
  }
}
