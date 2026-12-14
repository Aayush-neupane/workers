import assert from "node:assert/strict";
import test from "node:test";
import {
  broadcastSchema,
  companyInvoiceStatusSchema,
  companyUpdateSchema,
  couponCreateSchema,
  serviceCreateSchema,
  serviceUpdateSchema,
  staffUpdateSchema,
} from "../../src/contracts/admin.ts";
import { can, landingPath } from "../../src/features/admin/permissions.ts";

const phone = "9801234567";

test("companyUpdateSchema rejects {} (no default-fill trap)", () => {
  assert.equal(companyUpdateSchema.safeParse({}).success, false);
});

test("companyUpdateSchema accepts a single-field patch without filling defaults", () => {
  const parsed = companyUpdateSchema.safeParse({ name: "Sharma Traders" });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.deepEqual(Object.keys(parsed.data), ["name"]);
    assert.equal("billingMode" in parsed.data, false);
    assert.equal("paymentTermDays" in parsed.data, false);
  }
});

test("companyUpdateSchema still validates provided fields", () => {
  assert.equal(companyUpdateSchema.safeParse({ contactPhone: phone }).success, true);
  assert.equal(companyUpdateSchema.safeParse({ contactPhone: "123" }).success, false);
  assert.equal(companyUpdateSchema.safeParse({ billingMode: "WEEKLY" }).success, false);
});

const serviceBase = {
  slug: "tap-repair",
  categoryId: "00000000-0000-0000-0000-000000000000",
  name: "Tap repair",
  summary: "Fix a leaking tap.",
  description: "We fix the tap properly.",
  durationMinutes: 60,
};

test("serviceCreateSchema requires a positive price unless quote-priced", () => {
  assert.equal(
    serviceCreateSchema.safeParse({ ...serviceBase, pricingModel: "FIXED", basePricePaisa: 0 }).success,
    false,
  );
  assert.equal(
    serviceCreateSchema.safeParse({ ...serviceBase, pricingModel: "FIXED", basePricePaisa: 50000 }).success,
    true,
  );
  assert.equal(
    serviceCreateSchema.safeParse({
      ...serviceBase,
      pricingModel: "INSPECTION_QUOTE",
      basePricePaisa: 0,
    }).success,
    true,
  );
  assert.equal(
    serviceCreateSchema.safeParse({
      ...serviceBase,
      pricingModel: "CUSTOM_QUOTE",
      basePricePaisa: 0,
    }).success,
    true,
  );
});

test("serviceUpdateSchema price refine applies when both fields are sent", () => {
  assert.equal(
    serviceUpdateSchema.safeParse({ pricingModel: "FIXED", basePricePaisa: 0 }).success,
    false,
  );
  assert.equal(serviceUpdateSchema.safeParse({ basePricePaisa: 0 }).success, true);
  assert.equal(serviceUpdateSchema.safeParse({}).success, false);
});

test("coupon amountRupees validates decimal string and range", () => {
  const base = { code: "SAVE10", reason: "Promo approved by office" };
  assert.equal(couponCreateSchema.safeParse({ ...base, amountRupees: "250" }).success, true);
  assert.equal(couponCreateSchema.safeParse({ ...base, amountRupees: "250.50" }).success, true);
  assert.equal(couponCreateSchema.safeParse({ ...base, amountRupees: "abc" }).success, false);
  assert.equal(couponCreateSchema.safeParse({ ...base, amountRupees: "10.999" }).success, false);
  assert.equal(couponCreateSchema.safeParse({ ...base, amountRupees: "5" }).success, false);
  assert.equal(couponCreateSchema.safeParse({ ...base, amountRupees: "100001" }).success, false);
  assert.equal(couponCreateSchema.safeParse({ ...base, amountRupees: "-50" }).success, false);
});

test("coupon expiresAt must be in the future", () => {
  const base = { code: "SAVE10", amountRupees: "250", reason: "Promo approved by office" };
  const past = new Date(Date.now() - 60_000).toISOString();
  const future = new Date(Date.now() + 86_400_000).toISOString();
  assert.equal(couponCreateSchema.safeParse({ ...base, expiresAt: past }).success, false);
  assert.equal(couponCreateSchema.safeParse({ ...base, expiresAt: future }).success, true);
  assert.equal(couponCreateSchema.safeParse({ ...base }).success, true);
});

test("broadcast href rejects backslash, encoded slash/backslash and controls", () => {
  const base = { audience: "customers" as const, title: "Hello", body: "A message for you" };
  assert.equal(broadcastSchema.safeParse({ ...base, href: "/bookings" }).success, true);
  assert.equal(broadcastSchema.safeParse({ ...base, href: "" }).success, true);
  assert.equal(broadcastSchema.safeParse({ ...base, href: "/bookings\\..\\admin" }).success, false);
  assert.equal(broadcastSchema.safeParse({ ...base, href: "/%2fadmin" }).success, false);
  assert.equal(broadcastSchema.safeParse({ ...base, href: "/%2Fadmin" }).success, false);
  assert.equal(broadcastSchema.safeParse({ ...base, href: "/%5cadmin" }).success, false);
  assert.equal(broadcastSchema.safeParse({ ...base, href: "/bookings\u0001x" }).success, false);
  assert.equal(broadcastSchema.safeParse({ ...base, href: "//evil.example" }).success, false);
  assert.equal(broadcastSchema.safeParse({ ...base, href: "https://evil.example" }).success, false);
});

test("companyInvoiceStatusSchema requires a reason to void", () => {
  const invoiceId = "00000000-0000-0000-0000-000000000000";
  assert.equal(companyInvoiceStatusSchema.safeParse({ invoiceId, action: "send" }).success, true);
  assert.equal(companyInvoiceStatusSchema.safeParse({ invoiceId, action: "pay" }).success, true);
  assert.equal(companyInvoiceStatusSchema.safeParse({ invoiceId, action: "void" }).success, false);
  assert.equal(
    companyInvoiceStatusSchema.safeParse({ invoiceId, action: "void", reason: "Duplicate bill" })
      .success,
    true,
  );
  assert.equal(
    companyInvoiceStatusSchema.safeParse({ invoiceId, action: "void", reason: "no" }).success,
    false,
  );
});

test("staffUpdateSchema requires a reason", () => {
  const userId = "00000000-0000-0000-0000-000000000000";
  assert.equal(staffUpdateSchema.safeParse({ userId, roles: ["ADMIN"] }).success, false);
  assert.equal(
    staffUpdateSchema.safeParse({ userId, roles: ["ADMIN"], reason: "Covering leave rota" })
      .success,
    true,
  );
});

test("ADMIN loses staff.manage and settings.edit; SUPERADMIN keeps them", () => {
  assert.equal(can(["ADMIN"], "staff.manage"), false);
  assert.equal(can(["ADMIN"], "settings.edit"), false);
  assert.equal(can(["SUPERADMIN"], "staff.manage"), true);
  assert.equal(can(["SUPERADMIN"], "settings.edit"), true);
  // Everything else stays for ADMIN, and landing is unaffected.
  assert.equal(can(["ADMIN"], "finance.settle"), true);
  assert.equal(can(["ADMIN"], "settings.view"), true);
  assert.equal(can(["ADMIN"], "dashboard.view"), true);
  assert.equal(landingPath(["ADMIN"]), "/admin");
});
