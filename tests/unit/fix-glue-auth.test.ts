import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  createEmailVerifyToken,
  emailVerifyPath,
  EMAIL_VERIFY_TTL_MS,
  hashEmailVerifyToken,
  isEmailVerifyTokenCurrent,
} from "../../src/features/auth/email-verify.ts";
import {
  isMfaLockedOut,
  MFA_FAILURE_RESET,
  MFA_LOCKOUT_MS,
  MFA_MAX_FAILED_ATTEMPTS,
  nextMfaFailure,
} from "../../src/features/auth/mfa-lockout.ts";

const root = fileURLToPath(new URL("../..", import.meta.url));
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

test("email verify token: only the hash is stored, expiry is 30 minutes", () => {
  const now = new Date("2026-12-14T00:00:00.000Z");
  const { token, tokenHash, expiresAt } = createEmailVerifyToken(now);
  assert.ok(token.length >= 32);
  assert.notEqual(tokenHash, token);
  assert.equal(tokenHash, hashEmailVerifyToken(token));
  assert.equal(expiresAt.getTime() - now.getTime(), EMAIL_VERIFY_TTL_MS);
  assert.equal(EMAIL_VERIFY_TTL_MS, 30 * 60_000);
});

test("email verify token: current only for the right token before expiry", () => {
  const now = new Date("2026-12-14T00:00:00.000Z");
  const { token, tokenHash, expiresAt } = createEmailVerifyToken(now);
  assert.equal(isEmailVerifyTokenCurrent({ token, storedHash: tokenHash, expiresAt }, now), true);
  assert.equal(
    isEmailVerifyTokenCurrent({ token: "wrong-token", storedHash: tokenHash, expiresAt }, now),
    false,
  );
  const after = new Date(now.getTime() + EMAIL_VERIFY_TTL_MS);
  assert.equal(isEmailVerifyTokenCurrent({ token, storedHash: tokenHash, expiresAt }, after), false);
  assert.equal(isEmailVerifyTokenCurrent({ token, storedHash: null, expiresAt }, now), false);
  assert.equal(isEmailVerifyTokenCurrent({ token: "", storedHash: tokenHash, expiresAt }, now), false);
});

test("email verify path targets the GET route", () => {
  assert.equal(emailVerifyPath("a b"), "/api/v1/auth/email/verify?token=a%20b");
});

test("MFA failures lock out at 5 for 15 minutes, then the counter resets", () => {
  const now = new Date("2026-12-14T00:00:00.000Z");
  assert.equal(MFA_MAX_FAILED_ATTEMPTS, 5);
  assert.deepEqual(nextMfaFailure(0, now), { mfaFailedAttempts: 1, mfaLockoutUntil: null });
  assert.deepEqual(nextMfaFailure(3, now), { mfaFailedAttempts: 4, mfaLockoutUntil: null });
  const locked = nextMfaFailure(4, now);
  assert.equal(locked.mfaFailedAttempts, 0);
  assert.equal(locked.mfaLockoutUntil?.getTime(), now.getTime() + MFA_LOCKOUT_MS);
  assert.equal(MFA_LOCKOUT_MS, 15 * 60_000);
});

test("MFA lockout window and success reset", () => {
  const now = new Date("2026-12-14T00:00:00.000Z");
  assert.equal(isMfaLockedOut(new Date(now.getTime() + 1), now), true);
  assert.equal(isMfaLockedOut(now, now), false);
  assert.equal(isMfaLockedOut(new Date(now.getTime() - 1), now), false);
  assert.equal(isMfaLockedOut(null, now), false);
  assert.deepEqual(MFA_FAILURE_RESET, { mfaFailedAttempts: 0, mfaLockoutUntil: null });
});

test("profile wiring: new email stores a token hash and sends without leaking it", () => {
  const profile = read("src/features/auth/profile.ts");
  assert.match(profile, /emailVerifyTokenHash: verification\?\.tokenHash/);
  assert.match(profile, /emailVerifyExpiresAt: verification\?\.expiresAt/);
  assert.match(profile, /getEmailDriver\(\)\.send/);
  assert.match(profile, /verifyEmailToken/);
  // No token/address logging in this layer; the console driver logs masked only.
  assert.doesNotMatch(profile, /console\.(log|info|warn|error)/);
});

test("consent wiring: revocation upserts granted=false instead of deleting", () => {
  const profile = read("src/features/auth/profile.ts");
  assert.match(profile, /granted: false/);
  assert.match(profile, /granted: true, grantedAt: now/);
  assert.doesNotMatch(profile, /consentRecord\.deleteMany/);
});

test("MFA wiring: direct verifyTotpStep, lockout on verify/confirm, no audit casts", () => {
  const mfa = read("src/features/auth/mfa.ts");
  assert.match(mfa, /import \{ generateTotpSecret, otpauthUri, verifyTotpStep \} from "@\/lib\/totp"/);
  assert.doesNotMatch(mfa, /verifyTotpStepSafe|totpLib|as AuditAction/);
  assert.match(mfa, /recordMfaFailure\(userId\)/);
  assert.match(mfa, /mfaLockoutUntil/);
  assert.match(mfa, /"RATE_LIMITED".*429/s);
});

test("email verify route redirects to /account", () => {
  const route = read("src/app/api/v1/auth/email/verify/route.ts");
  assert.match(route, /export async function GET/);
  assert.match(route, /verifyEmailToken\(token\)/);
  assert.match(route, /NextResponse\.redirect\(new URL\("\/account", request\.url\), 303\)/);
});

test("no Google references remain in the auth partition", () => {
  for (const rel of [
    "src/features/auth/profile.ts",
    "src/features/auth/mfa.ts",
    "src/contracts/auth.ts",
    "src/app/api/v1/me/route.ts",
  ]) {
    assert.doesNotMatch(read(rel), /google/i, rel);
  }
});
