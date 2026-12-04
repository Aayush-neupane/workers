/**
 * Public smoke check. Run against a production build:
 *   npm run start
 *   npm run smoke
 *
 * Set SMOKE_BASE_URL to check a deployed origin.
 */
const base = (process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:3001").replace(/\/$/, "");

const checks = [
  { path: "/", expect: "For everything your home could be." },
  { path: "/services", expect: "Services in Damak" },
  { path: "/services/ceiling-fan-installation", expect: "Ceiling fan installation" },
  { path: "/categories/electrical", expect: "Electrical in Damak" },
  { path: "/how-it-works", expect: "How booking works" },
  { path: "/for-pros", expect: "Earn with Sajilo Damak" },
  { path: "/about", expect: "About Sajilo Damak" },
  { path: "/contact", expect: "Contact the office" },
  { path: "/help", expect: "Help and support" },
  { path: "/privacy", expect: "Privacy" },
  { path: "/terms", expect: "Terms" },
  { path: "/signin", expect: "Sign in" },
  { path: "/no-such-page", expect: "This page took the day off.", status: 404 },
  { path: "/services/no-such-service", expect: "This page took the day off.", status: 404 },
  { path: "/api/health", expect: '"status":"ok"' },
  { path: "/sitemap.xml", expect: "<urlset" },
  { path: "/robots.txt", expect: "Sitemap" },
  { path: "/manifest.webmanifest", expect: '"name"' },
  { path: "/sw.js", expect: "sajilo-v2" },
];

let failed = 0;

for (const check of checks) {
  try {
    const response = await fetch(base + check.path, { redirect: "manual" });
    const body = await response.text();
    const expectedStatus = check.status ?? 200;
    const ok = response.status === expectedStatus && body.includes(check.expect);
    if (!ok) {
      failed += 1;
      console.error(
        `FAIL ${check.path} status=${response.status} expected=${expectedStatus} missing=${JSON.stringify(check.expect)}`,
      );
    } else {
      console.log(`ok   ${check.path}`);
    }
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${check.path} ${error instanceof Error ? error.message : String(error)}`);
  }
}

if (failed > 0) {
  console.error(`\n${failed} smoke check(s) failed`);
  process.exit(1);
}

console.log(`\nAll ${checks.length} smoke checks passed`);
