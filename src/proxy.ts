import { NextResponse, type NextRequest } from "next/server";
import { OFFICE_COOKIE, PREVIEW_COOKIE } from "@/features/auth/cookies";
import { LOCALE_COOKIE } from "@/i18n/dict";
import { defaultWorkerLocale } from "@/i18n/locale-default";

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

const UUID_OR_ULID = new RegExp(
  "^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9A-HJKMNP-TV-Z]{26})$",
  "i",
);

export function proxy(request: NextRequest) {
  // Only a bounded UUID/ULID sent by a trusted hop is echoed back; anything
  // else (arbitrary client text) is replaced with a fresh id.
  const inboundId = request.headers.get(REQUEST_ID_HEADER);
  const requestId =
    inboundId && UUID_OR_ULID.test(inboundId) ? inboundId : crypto.randomUUID();
  const isDev = process.env.NODE_ENV === "development";

  // Per-request nonce CSP (Next 16 docs: guides/content-security-policy):
  // the nonce travels in the request `x-nonce` + CSP headers so Next
  // attaches it to the framework/inline scripts it emits. Scripts need the
  // nonce ('strict-dynamic'); styles keep 'unsafe-inline' only because
  // React inline style attributes (admin charts, hero carousel) are not
  // nonce-able elements — style-src-attr would otherwise block them.
  // Nonce enforcement forces dynamic rendering: prerendered pages cannot
  // carry a per-request nonce, so runtime smoke must confirm pages render
  // dynamically (see the fix report).
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "script-src-attr 'none'",
    // A nonce makes browsers ignore 'unsafe-inline' for style attributes,
    // which React/Next inline styles and the dev indicator rely on.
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
    "report-uri /api/v1/csp-report",
    "report-to csp",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(REQUEST_ID_HEADER, requestId);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  requestHeaders.set("x-pathname", request.nextUrl.pathname.slice(0, 2048));

  // A pro who has never chosen a language lands on Nepali. The choice sticks
  // once they use the header toggle.
  const workerLocale = defaultWorkerLocale(
    request.nextUrl.pathname,
    request.cookies.get(LOCALE_COOKIE)?.value,
  );
  if (workerLocale) {
    const cookie = requestHeaders.get("cookie");
    requestHeaders.set(
      "cookie",
      cookie ? `${cookie}; ${LOCALE_COOKIE}=${workerLocale}` : `${LOCALE_COOKIE}=${workerLocale}`,
    );
  }

  const isOffice = request.cookies.get(OFFICE_COOKIE)?.value === "1";
  const isPreview = request.cookies.get(PREVIEW_COOKIE)?.value === "1";

  const response =
    isOffice && !isPreview && officeRedirect(request.nextUrl.pathname)
      ? NextResponse.redirect(new URL("/admin", request.url))
      : NextResponse.next({
          request: { headers: requestHeaders },
        });

  response.headers.set(REQUEST_ID_HEADER, requestId);
  if (workerLocale) {
    response.cookies.set(LOCALE_COOKIE, workerLocale, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 365 * 24 * 60 * 60,
    });
  }
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Reporting-Endpoints", 'csp="/api/v1/csp-report"');
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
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
  // The HMR channel must bypass the proxy: rewriting its request/response
  // headers breaks the upgrade and the browser reconnects in a loop.
  matcher: ["/((?!_next/static|_next/image|_next/webpack-hmr|favicon.ico).*)"],
};
