import { NextResponse, type NextRequest } from "next/server";
import { OFFICE_COOKIE, PREVIEW_COOKIE } from "@/features/auth/cookies";

/**
 * Request id + baseline security headers for every request, including the
 * enforced Content-Security-Policy.
 */
const REQUEST_ID_HEADER = "x-request-id";

/** Office accounts see the console instead of the public site unless previewing. */
function officeRedirect(pathname: string): boolean {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return false;
  if (pathname === "/api" || pathname.startsWith("/api/")) return false;
  if (pathname.startsWith("/signin") || pathname === "/dev" || pathname.startsWith("/dev/")) return false;
  if (pathname.startsWith("/_next/")) return false;
  if (/\.[a-z0-9]+$/i.test(pathname)) return false;
  return true;
}

export function proxy(request: NextRequest) {
  const requestId = request.headers.get(REQUEST_ID_HEADER) ?? crypto.randomUUID();
  const isDev = process.env.NODE_ENV === "development";

  // The Next runtime injects inline bootstrap scripts, so the enforced policy
  // allows inline script but no third-party origins. A nonce policy would force
  // every page to render dynamically; revisit if a CDN edge cache is added.
  // Inline event-handler attributes are still blocked outright.
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'" + (isDev ? " ws:" : ""),
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(REQUEST_ID_HEADER, requestId);

  const isOffice = request.cookies.get(OFFICE_COOKIE)?.value === "1";
  const isPreview = request.cookies.get(PREVIEW_COOKIE)?.value === "1";

  const response =
    isOffice && !isPreview && officeRedirect(request.nextUrl.pathname)
      ? NextResponse.redirect(new URL("/admin", request.url))
      : NextResponse.next({
          request: { headers: requestHeaders },
        });

  response.headers.set(REQUEST_ID_HEADER, requestId);
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "geolocation=(self), camera=(self), microphone=(), payment=()",
  );
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");

  if (process.env.NODE_ENV === "production") {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains; preload",
    );
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
