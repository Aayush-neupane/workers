import { NextResponse } from "next/server";
import { verifyEmailToken } from "@/features/auth/profile";

export const dynamic = "force-dynamic";

/**
 * Browser link from the verification email (GET /api/v1/auth/email/verify?token=…).
 * Every outcome redirects to /account: no validity oracle, and the account
 * page shows the resulting verification state.
 */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  await verifyEmailToken(token);
  return NextResponse.redirect(new URL("/account", request.url), 303);
}
