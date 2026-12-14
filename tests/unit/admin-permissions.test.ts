import assert from "node:assert/strict";
import test from "node:test";
import { can, landingPath, permissionsFor } from "../../src/features/admin/permissions.ts";

// ADMIN no longer gets staff.manage/settings.edit; SUPERADMIN-only.
test("superadmin gets every office permission; admin keeps all but staff/settings", () => {
  assert.equal(can(["ADMIN"], "finance.settle"), true);
  assert.equal(can(["SUPERADMIN"], "settings.edit"), true);
  assert.equal(can(["SUPERADMIN"], "staff.manage"), true);
  assert.equal(can(["ADMIN"], "audit.view"), true);
  assert.equal(can(["ADMIN"], "staff.manage"), false);
  assert.equal(can(["ADMIN"], "settings.edit"), false);
  assert.equal(can(["ADMIN"], "customers.view"), true);
  assert.equal(can(["SUPPORT"], "staff.manage"), false);
});

test("support can run bookings and tickets but not money or catalog", () => {
  assert.equal(can(["SUPPORT"], "bookings.cancel"), true);
  assert.equal(can(["SUPPORT"], "support.resolve"), true);
  assert.equal(can(["SUPPORT"], "reviews.moderate"), true);
  assert.equal(can(["SUPPORT"], "customers.view"), true);
  assert.equal(can(["SUPPORT"], "reports.view"), false);
  assert.equal(can(["SUPPORT"], "finance.view"), false);
  assert.equal(can(["SUPPORT"], "catalog.edit"), false);
  assert.equal(can(["SUPPORT"], "workers.verify"), false);
});

test("verification can review pros but not settle or reply to tickets", () => {
  assert.equal(can(["VERIFICATION"], "workers.verify"), true);
  assert.equal(can(["VERIFICATION"], "workers.suspend"), true);
  assert.equal(can(["VERIFICATION"], "bookings.cancel"), false);
  assert.equal(can(["VERIFICATION"], "support.reply"), false);
  assert.equal(can(["VERIFICATION"], "finance.view"), false);
});

test("customers and pros get no console access", () => {
  assert.deepEqual(permissionsFor(["CUSTOMER"]), []);
  assert.equal(can(["WORKER"], "dashboard.view"), false);
  assert.equal(landingPath(["CUSTOMER"]), null);
});

test("a person with two roles gets the union, without duplicates", () => {
  const granted = permissionsFor(["SUPPORT", "VERIFICATION"]);
  assert.equal(granted.includes("support.reply"), true);
  assert.equal(granted.includes("workers.verify"), true);
  assert.equal(new Set(granted).size, granted.length);
});

test("landing path matches the first permitted console page", () => {
  assert.equal(landingPath(["SUPPORT"]), "/admin");
  assert.equal(landingPath(["VERIFICATION"]), "/admin");
  assert.equal(landingPath(["ADMIN"]), "/admin");
});
