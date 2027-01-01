/**
 * Public smoke check. Run against a production build:
 *   npm run start
 *   npm run smoke
 *
 * Set SMOKE_BASE_URL to check a deployed origin.
 */
const base = (process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:3001").replace(/\/$/, "");

const checks = [
  { path: "/", expect: "home team." },
  { path: "/services", expect: "Services and prices" },
  { path: "/services/ceiling-fan-installation", expect: "Ceiling fan installation" },
  { path: "/categories/electrical", expect: "Electrical in Damak" },
  { path: "/how-it-works", expect: "How booking works" },
  { path: "/for-pros", expect: "How the office hires pros" },
  { path: "/about", expect: "About Sajilo DMK" },
  { path: "/contact", expect: "Contact the office" },
  { path: "/help", expect: "Help and support" },
  { path: "/privacy", expect: "Privacy" },
  { path: "/terms", expect: "Terms" },
  { path: "/signin", expect: "Sign in" },
  { path: "/no-such-page", expect: "This page took the day off.", status: 404 },
  { path: "/services/no-such-service", expect: "This page took the day off.", status: 404 },
  { path: "/api/health", expect: '"ok":true' },
  { path: "/sitemap.xml", expect: "<urlset" },
  { path: "/robots.txt", expect: "Sitemap" },
  { path: "/manifest.webmanifest", expect: '"name"' },
  { path: "/sw.js", expect: "const VERSION =" },
];

const MAX_BODY_CHARS = 2_000_000;

let failed = 0;
let total = checks.length;

for (const check of checks) {
  try {
    const response = await fetch(base + check.path, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    const body = await response.text();
    const expectedStatus = check.status ?? 200;
    let ok = response.status === expectedStatus && body.includes(check.expect);
    let headerProblem = "";
    if (body.length > MAX_BODY_CHARS) {
      ok = false;
      headerProblem = ` body-too-large=${body.length}`;
    }
    // Home must carry the app-set CSP and nosniff (src/proxy.ts).
    if (check.path === "/" && !headerProblem) {
      const csp = response.headers.get("content-security-policy");
      const nosniff = response.headers.get("x-content-type-options");
      const nosniffValues = (nosniff ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
      if (!csp || nosniffValues.length === 0 || nosniffValues.some((value) => value !== "nosniff")) {
        ok = false;
        headerProblem = ` security-headers csp=${csp ? "set" : "MISSING"} nosniff=${nosniff ?? "MISSING"}`;
      }
    }
    if (!ok) {
      failed += 1;
      console.error(
        `FAIL ${check.path} status=${response.status} expected=${expectedStatus} missing=${JSON.stringify(check.expect)}${headerProblem}`,
      );
    } else {
      console.log(`ok   ${check.path}`);
    }
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${check.path} ${error instanceof Error ? error.message : String(error)}`);
  }
}

// Protected routes must refuse unauthenticated callers.
total += 1;
try {
  const response = await fetch(`${base}/api/v1/me`, {
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  });
  await response.text();
  if (response.status === 401) {
    console.log("ok   /api/v1/me (401 unauthenticated)");
  } else {
    failed += 1;
    console.error(`FAIL /api/v1/me status=${response.status} expected=401 unauthenticated`);
  }
} catch (error) {
  failed += 1;
  console.error(`FAIL /api/v1/me ${error instanceof Error ? error.message : String(error)}`);
}

if (failed > 0) {
  console.error(`\n${failed} smoke check(s) failed`);
  process.exit(1);
}

console.log(`\nAll ${total} smoke checks passed`);
