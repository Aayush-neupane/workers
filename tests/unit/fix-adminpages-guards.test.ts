import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = join(import.meta.dirname, "..", "..");

function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

function* tsxFiles(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) yield* tsxFiles(path);
    else if (path.endsWith(".tsx")) yield path;
  }
}

test("customers/[id] metadata is gated and carries no customer PII", () => {
  const src = read("src/app/(admin)/admin/customers/[id]/page.tsx");
  const meta = src.slice(src.indexOf("generateMetadata"), src.indexOf("export default"));
  assert.match(meta, /pageActor\("customers\.view"\)/);
  assert.doesNotMatch(meta, /getAdminCustomer|customer\.name|customer\.phone/);
  assert.match(meta, /t\.admin\.customersTitle/);
});

test("admin layout fails closed", () => {
  const src = read("src/app/(admin)/layout.tsx");
  assert.match(src, /redirect\("\/signin\?next=\/admin"\)/);
  assert.match(src, /AdminForbidden/);
});

test("worker layout requires actor and sends non-profiles to join (preview exempt)", () => {
  const src = read("src/app/(worker)/layout.tsx");
  assert.match(src, /redirect\("\/signin\?next=\/worker\/join"\)/);
  assert.match(src, /referer\.includes\("\/worker\/join"\)/);
  assert.match(src, /redirect\("\/worker\/join"\)/);
  assert.match(src, /PREVIEW_COOKIE/);
  assert.match(src, /getWorkerOnboarding/);
});

test("dashboard renders stat values only with their permission", () => {
  const src = read("src/app/(admin)/admin/page.tsx");
  assert.match(src, /allowed: can\(actor\.roles, "finance\.view"\)/);
  assert.match(src, /allowed: can\(actor\.roles, "workers\.verify"\)/);
  assert.match(src, /allowed: can\(actor\.roles, "reviews\.moderate"\)/);
  assert.ok(src.split("stat.allowed ? stat.value").length >= 3);
  assert.match(src, /canAudit/);
  assert.match(src, /min-h-11/);
});

test("booking detail uses final amount, clamped ledger, gated refs and decisions", () => {
  const src = read("src/app/(admin)/admin/bookings/[id]/page.tsx");
  assert.match(src, /booking\.finalPaisa/);
  assert.match(src, /effectiveCommissionPaisa\(/);
  assert.match(src, /canFinance \?/);
  assert.match(src, /canDecideReschedule \?/);
  assert.match(src, /eventLabels\[event\.type\] \?\? event\.type/);
  assert.match(src, /booking\.ledger\.adjustmentPaisa > 0/);
  assert.match(src, /t\.admin\.adjustmentTitle/);
});

test("finance ledger uses clamped effective commission", () => {
  const src = read("src/app/(admin)/admin/finance/page.tsx");
  assert.match(src, /effectiveCommissionPaisa\(entry\.commissionPaisa, entry\.adjustmentPaisa\)/);
  assert.doesNotMatch(src, /entry\.commissionPaisa \+ entry\.adjustmentPaisa/);
});

test("settings renders the quote threshold as money", () => {
  const src = read("src/app/(admin)/admin/settings/page.tsx");
  assert.match(src, /formatNpr\(settings\.quoteThresholdPaisa\)/);
});

test("companies detail labels and links are accessible", () => {
  const src = read("src/app/(admin)/admin/companies/[id]/page.tsx");
  assert.match(src, /scope="col"/);
  assert.match(src, /t\.admin\.active/);
  assert.match(src, /md:hidden/);
  assert.doesNotMatch(src, /"ACTIVE"|"INACTIVE"/);
});

test("workers commission is finance-gated and documents follow verify permission", () => {
  const list = read("src/app/(admin)/admin/workers/page.tsx");
  assert.match(list, /canFinance/);
  assert.match(list, /t\.worker\.stateLabels/);
  const detail = read("src/app/(admin)/admin/workers/[id]/page.tsx");
  assert.match(detail, /documents=\{canVerify \? worker\.documents : \[\]\}/);
  assert.match(detail, /t\.worker\.payoutLabels/);
});

test("availability locks only under-review and suspended pros", () => {
  const src = read("src/app/(worker)/worker/availability/page.tsx");
  assert.match(src, /\["UNDER_REVIEW", "SUSPENDED"\]/);
  assert.doesNotMatch(src, /"UNDER_REVIEW", "VERIFIED"/);
});

test("customers search param is first-string and capped; inputs are 16px token", () => {
  const src = read("src/app/(admin)/admin/customers/page.tsx");
  assert.match(src, /\.slice\(0, 100\)/);
  assert.match(src, /text-body text-ink/);
});

test("bookings ward options come from settings with the ward label key", () => {
  const src = read("src/app/(admin)/admin/bookings/page.tsx");
  assert.match(src, /getAdminSettings\(\)/);
  assert.match(src, /settings\.wards\.map/);
  assert.match(src, /t\.booking\.wardLabel/);
  assert.doesNotMatch(src, /Ward \{/);
});

test("catalog uses priceLabel and formatDuration", () => {
  const src = read("src/app/(admin)/admin/catalog/page.tsx");
  assert.match(src, /priceLabel\(service\.pricingModel/);
  assert.match(src, /formatDuration\(service\.durationMinutes\)/);
});

test("support attachments only link same-site file URLs and actions take reply/resolve gates", () => {
  const src = read("src/app/(admin)/admin/support/[id]/page.tsx");
  assert.match(src, /startsWith\("\/api\/v1\/files\/"\)/);
  assert.match(src, /canReply=\{canReply\}/);
  assert.match(src, /canResolve=\{canResolve\}/);
});

test("worker week checks the profile and proposals map every status", () => {
  const week = read("src/app/(worker)/worker/week/page.tsx");
  assert.match(week, /getWorkerOnboarding/);
  assert.match(week, /sr-only/);
  const jobs = read("src/app/(worker)/worker/jobs/page.tsx");
  for (const status of ["PENDING", "APPROVED", "ACCEPTED", "REJECTED"]) {
    assert.match(jobs, new RegExp(`"${status}"`));
  }
  assert.match(jobs, /t\.worker\.stateLabels\[/);
});

test("no arbitrary text sizes remain in the admin/worker partition", () => {
  for (const base of ["src/app/(admin)", "src/app/(worker)"]) {
    for (const file of tsxFiles(join(root, base))) {
      assert.doesNotMatch(readFileSync(file, "utf8"), /text-\[/, file);
    }
  }
});
