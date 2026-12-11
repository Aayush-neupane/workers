import { companyRequestSchema } from "@/contracts/companies";
import { requireActor } from "@/features/auth/session";
import { requestCompanyAccount } from "@/features/companies/request";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const actor = await requireActor(request);

    const parsed = companyRequestSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Check the company details.", parsed.error.flatten().fieldErrors);
    }

    const result = await requestCompanyAccount({
      userId: actor.userId,
      payload: parsed.data,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
