import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

test("admin booking list/detail expose finalPaisa + discountPaisa", () => {
  const src = read("src/features/admin/bookings.ts");
  assert.match(src, /finalPaisa: number \| null;\n {2}discountPaisa: number;\n {2}createdAt: string;/);
  assert.match(src, /finalPaisa: true,\n {6}discountPaisa: true,\n {6}createdAt: true,/);
  assert.match(src, /discountPaisa: number;\n {2}commissionBps: number;/);
  assert.match(src, /discountPaisa: row\.discountPaisa,/);
});

test("no-show allows AWAITING_CONFIRMATION, clears code and reverses commission", () => {
  const src = read("src/features/admin/bookings.ts");
  assert.match(src, /\["CONFIRMED", "EN_ROUTE", "IN_PROGRESS", "AWAITING_CONFIRMATION"\]/);
  assert.match(src, /completionCodeHash: null,\n {8}completionCodeEnc: null,/);
  assert.match(src, /remainingCommissionPaisa\(/);
  assert.match(src, /tx\.commissionAdjustment\.create\(/);
  assert.match(src, /amountPaisa: -reversal,/);
});

test("dashboard skips gated fetches when actor roles are supplied", () => {
  const src = read("src/features/admin/bookings.ts");
  assert.match(src, /getDashboard\(actorRoles\?: readonly Role\[\]\)/);
  assert.match(src, /canFinance \? openCommissionPaisa\(\) : Promise\.resolve\(null\)/);
  assert.match(src, /commissionDuePaisa: canFinance \? commissionDue : null,/);
  assert.match(src, /pendingVerifications: canVerify \? pendingVerifications : null,/);
  assert.match(src, /pendingReviews: canReview \? pendingReviews : null,/);
});

test("rewards overview exposes referralCodeId on top referrers", () => {
  const src = read("src/features/admin/rewards.ts");
  assert.match(src, /topReferrers: \{ referralCodeId: string;/);
  assert.match(src, /referralCodeId: row\.referralCodeId,/);
});

test("quotes nav aligns with the quotes page permission", () => {
  const src = read("src/features/admin/navigation.ts");
  assert.match(src, /href: "\/admin\/quotes", label: t\.admin\.nav\.quotes, permission: "bookings\.assign"/);
});

test("worker detail passes the actor for the KYC read audit", () => {
  const src = read("src/app/(admin)/admin/workers/[id]/page.tsx");
  assert.match(src, /getAdminWorker\(id, actor\.userId\)/);
});

test("staff create form only offers SUPERADMIN to superadmins", () => {
  const src = read("src/app/(admin)/admin/staff/page.tsx");
  assert.match(src, /<StaffCreateForm canGrantSuperadmin=\{actor\.roles\.includes\("SUPERADMIN"\)\} \/>/);
});

test("support ticket actions receive reply/resolve permissions separately", () => {
  const src = read("src/app/(admin)/admin/support/[id]/page.tsx");
  assert.match(src, /canReply \|\| canResolve \? \(/);
  assert.match(src, /canReply=\{canReply\}\n {16}canResolve=\{canResolve\}/);
});

test("accept quote receives price, scope and slot label", () => {
  const src = read("src/app/(customer)/quotes/[id]/page.tsx");
  assert.match(src, /pricePaisa=\{proposal\.pricePaisa\}/);
  assert.match(src, /scope=\{proposal\.scope\}/);
  assert.match(src, /slotLabel=\{formatSlotRange\(new Date\(quote\.slotStart\), new Date\(quote\.slotEnd\)\)\}/);
});

test("reschedule route passes actor roles to the decision", () => {
  const src = read("src/app/api/v1/admin/bookings/[id]/reschedule/route.ts");
  assert.match(src, /roles: actor\.roles,/);
});

test("customer bookings list forwards cursor and limit", () => {
  const src = read("src/app/api/v1/bookings/route.ts");
  assert.match(src, /params\.get\("cursor"\)/);
  assert.match(src, /listCustomerBookings\(actor\.userId, \{ cursor, limit \}\)/);
});
