import { pushSubscribeSchema } from "@/contracts/payments";
import { requireActor } from "@/features/auth/session";
import { getAdminSettings } from "@/features/admin/settings";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { isAllowedPushEndpoint } from "@/lib/push-crypto";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const settings = await getAdminSettings();
    if (!settings.featureFlags.push) {
      throw new AppError("FORBIDDEN", "Push notifications are not enabled.", 403);
    }

    const parsed = pushSubscribeSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Invalid push subscription.", parsed.error.flatten().fieldErrors);
    }
    if (!isAllowedPushEndpoint(parsed.data.endpoint)) {
      return fail(422, "VALIDATION", "That push service is not supported.");
    }

    // An endpoint already owned by another user is never silently transferred.
    const existing = await getPrisma().pushSubscription.findUnique({
      where: { endpoint: parsed.data.endpoint },
      select: { userId: true },
    });
    if (existing && existing.userId !== actor.userId) {
      return fail(409, "CONFLICT", "That device is already subscribed on another account.");
    }

    await getPrisma().pushSubscription.upsert({
      where: { endpoint: parsed.data.endpoint },
      update: {
        userId: actor.userId,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        revokedAt: null,
      },
      create: {
        userId: actor.userId,
        endpoint: parsed.data.endpoint,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
      },
    });

    return ok({ subscribed: true }, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);

    await getPrisma().pushSubscription.updateMany({
      where: { userId: actor.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return ok({ unsubscribed: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
