import assert from "node:assert/strict";
import test from "node:test";
import { resolveOtpIntent } from "../../src/features/auth/otp-intent.ts";

test("no intent always proceeds (legacy auto flow)", () => {
  assert.equal(resolveOtpIntent(true), "proceed");
  assert.equal(resolveOtpIntent(false), "proceed");
  assert.equal(resolveOtpIntent(true, undefined), "proceed");
});

test("signup intent blocks existing accounts, allows new numbers", () => {
  assert.equal(resolveOtpIntent(true, "signup"), "account_exists");
  assert.equal(resolveOtpIntent(false, "signup"), "proceed");
});

test("login intent blocks unknown numbers, allows existing accounts", () => {
  assert.equal(resolveOtpIntent(false, "login"), "account_not_found");
  assert.equal(resolveOtpIntent(true, "login"), "proceed");
});
