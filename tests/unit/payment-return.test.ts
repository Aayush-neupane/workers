import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

test("the provider return route only confirms what the verified driver returns", () => {
  const route = read("src/app/api/v1/payments/return/[provider]/route.ts");
  assert.match(route, /const event = await getPaymentDriver\(\)\.verifyReturn\(/);
  assert.match(route, /if \(!event\) return back\("pending"\);/);
  assert.doesNotMatch(route, /status: "PAID"/);
});

test("live eSewa and Khalti verification checks the provider, not the browser", () => {
  const provider = read("src/features/payments/provider.ts");
  assert.match(provider, /if \(status\.status !== "COMPLETE"\) return null;/);
  assert.match(provider, /if \(khaltiOutcome\(String\(lookup\.status\)\) !== "PAID"\) return null;/);
  assert.match(provider, /parseEsewaReturn\(data, settings\.secret\)/);
});
