import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

function* tsxFiles(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) yield* tsxFiles(path);
    else if (path.endsWith(".tsx")) yield path;
  }
}

test("refund form sends paidVia + Idempotency-Key and gates submit on paidVia", () => {
  const src = read("src/components/admin/refund-payment-form.tsx");
  assert.match(src, /paidVia\.trim\(\)/);
  assert.match(src, /\{ "Idempotency-Key": idemKey \}/);
  assert.match(src, /paidVia\.trim\(\)\.length < 3/);
  assert.match(src, /setIdemKey\(crypto\.randomUUID\(\)\)/);
});

test("settlement/payout/adjustment cards send Idempotency-Key, regenerated on success", () => {
  for (const file of ["settlement-card", "payout-card", "adjustment-card"]) {
    const src = read(`src/components/admin/${file}.tsx`);
    assert.match(src, /\{ "Idempotency-Key": idemKey \}/, file);
    assert.match(src, /useState\(\(\) => crypto\.randomUUID\(\)\)/, file);
    assert.match(src, /setIdemKey\(crypto\.randomUUID\(\)\)/, file);
  }
});

test("settlement regenerates the key when the amount changes", () => {
  const src = read("src/components/admin/settlement-card.tsx");
  assert.match(src, /setAmount\(event\.target\.value\);\s+setIdemKey\(crypto\.randomUUID\(\)\)/);
});

test("staff roles save sends full roles[] with reason and gates on it", () => {
  const src = read("src/components/admin/staff-role-form.tsx");
  assert.match(src, /roles: selectedRoles,\s+reason: rolesReason\.trim\(\)/);
  assert.match(src, /rolesReason\.trim\(\)\.length < 5/);
  assert.match(src, /<textarea/);
});

test("every component posting to admin finance/refund sends an Idempotency-Key header", () => {
  const offenders: string[] = [];
  for (const file of tsxFiles(join(root, "src/components"))) {
    const src = readFileSync(file, "utf8");
    if (/postJson[^(]*\([^)]*admin\/(finance\/(settlements|payouts|adjustments)|payments\/[^"]*\/refund)/.test(src)) {
      if (!src.includes('"Idempotency-Key": idemKey')) offenders.push(file);
    }
  }
  assert.deepEqual(offenders, []);
});
