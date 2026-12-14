import { companyInvoiceSchema, companyInvoiceStatusSchema } from "@/contracts/admin";
import { requirePermission } from "@/features/auth/session";
import { generateCompanyInvoice, setCompanyInvoiceStatus } from "@/features/admin/companies";
import { assertSameOrigin, fail, handleRouteError, ok, readJson } from "@/lib/api";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("companies.manage", request);
    const { id } = await params;
    const parsed = companyInvoiceSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Choose a billing period.", parsed.error.flatten().fieldErrors);
    }
    const result = await generateCompanyInvoice({
      companyId: id,
      actorUserId: actor.userId,
      payload: parsed.data,
    });
    return ok(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error, request);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requirePermission("companies.manage", request);
    const { id } = await params;
    const body = await readJson(request);
    const parsed = companyInvoiceStatusSchema.safeParse(body);
    if (!parsed.success) {
      return fail(422, "VALIDATION", "Choose an invoice action.", parsed.error.flatten().fieldErrors);
    }
    const reason =
      body !== null && typeof body === "object" && "reason" in body
        ? String((body as { reason?: unknown }).reason ?? "")
        : "";
    await setCompanyInvoiceStatus({
      companyId: id,
      invoiceId: parsed.data.invoiceId,
      actorUserId: actor.userId,
      action: parsed.data.action,
      reason,
    });
    return ok({ updated: true });
  } catch (error) {
    return handleRouteError(error, request);
  }
}
