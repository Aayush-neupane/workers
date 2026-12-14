import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { safeInternalPath } from "../../src/lib/paths.ts";

const root = fileURLToPath(new URL("../..", import.meta.url));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

test("repeated ?next= normalizes to the first string before safeInternalPath", () => {
  const raw: string | string[] | undefined = ["/bookings", "//evil.test"];
  const first = Array.isArray(raw) ? raw[0] : raw;
  assert.equal(safeInternalPath(first), "/bookings");
  assert.equal(safeInternalPath(Array.isArray(["//evil.test"]) ? ["//evil.test"][0] : undefined), "/account");
});

test("sign-in page is phone OTP only, with no Google auth UI", () => {
  const page = read("src/app/(marketing)/signin/page.tsx");
  assert.match(page, /SignInForm/);
  assert.match(page, /Array\.isArray\(params\.next\)/);
  assert.doesNotMatch(page, /GoogleButton|googleConfigured|googleError|method=phone|\?google=/);
});

test("the Google complete landing page is deleted", () => {
  assert.equal(existsSync(join(root, "src/app/(marketing)/signin/complete/page.tsx")), false);
});

test("mfa landing wraps the pending next in safeInternalPath", () => {
  const page = read("src/app/(marketing)/signin/mfa/page.tsx");
  assert.match(page, /safeInternalPath\(pending\.next\)/);
  assert.doesNotMatch(page, /as never/);
});

test("customer layout redirects anonymous visitors to sign-in", () => {
  const layout = read("src/app/(customer)/layout.tsx");
  assert.match(layout, /if \(!actor\)/);
  assert.match(layout, /safeInternalPath\(candidate, "\/signin"\)/);
  assert.match(layout, /"\/signin"/);
});

test("notification hrefs go through safeInternalPath without casts", () => {
  for (const rel of ["src/app/(customer)/alerts/page.tsx", "src/app/(customer)/bookings/page.tsx"]) {
    const page = read(rel);
    assert.match(page, /safeInternalPath\(notification\.href, "\/alerts"\)/);
    assert.doesNotMatch(page, /notification\.href as never/);
  }
});

test("bundles and seasonal prices come from the catalog, not the dictionary", () => {
  const bundles = read("src/app/(marketing)/bundles/page.tsx");
  assert.match(bundles, /getServiceBySlug/);
  assert.match(bundles, /priceLabel\(item\.pricingModel, item\.basePricePaisa\)/);
  assert.doesNotMatch(bundles, /pricePaisa/);
  const seasonal = read("src/app/(marketing)/seasonal/page.tsx");
  assert.match(seasonal, /getServiceBySlug/);
  assert.match(seasonal, /priceLabel\(item\.pricingModel, item\.basePricePaisa\)/);
});

test("robots disallows the private routes and no page hardcodes the origin", () => {
  const robots = read("src/app/robots.ts");
  for (const path of ["/quotes", "/receipts", "/rewards", "/support", "/worker", "/signin"]) {
    assert.ok(robots.includes(`"${path}"`), path);
  }
  const dirs = ["src/app/(marketing)", "src/app/(customer)", "src/app/(booking)"];
  const walk = (dir: string): string[] =>
    readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
      const rel = join(dir, entry.name);
      return entry.isDirectory() ? walk(rel) : [rel];
    });
  for (const rel of dirs.flatMap(walk)) {
    if (/\.tsx?$/.test(rel)) {
      assert.doesNotMatch(read(rel), /process\.env\.APP_ORIGIN \?\?/, rel);
      assert.doesNotMatch(read(rel), /text-\[|rounded-\[/, rel);
    }
  }
});

test("globals theme text sizes reference the type tokens", () => {
  const css = read("src/app/globals.css");
  assert.match(css, /--text-display-xl: var\(--type-display-xl-size\)/);
  assert.match(css, /--color-brass: var\(--brick-300\)/);
  assert.match(css, /--color-pine: var\(--brand-900\)/);
});
