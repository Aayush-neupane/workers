import { consentSchema } from "@/contracts/auth";
import { recordConsent } from "@/features/auth/profile";
import { requireActor } from "@/features/auth/session";
import { assertSameOrigin, clientIp, fail, handleRouteError, ok, readJson } from "@/lib/api";
import { sha256Hex } from "@/lib/crypto";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);
    const parsed = consentSchema.safeParse(await readJson(request));

    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the consent details.");
    }

    const ip = clientIp(request);
    await recordConsent({
      userId: actor.userId,
      kind: parsed.data.kind,
      version: parsed.data.version,
      granted: parsed.data.granted,
      ipHash: ip ? sha256Hex(ip) : null,
    });

    return ok({ recorded: parsed.data.granted });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
