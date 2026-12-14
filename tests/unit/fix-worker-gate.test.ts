import assert from "node:assert/strict";
import test from "node:test";
import { coversSlot } from "../../src/features/worker/availability.ts";
import { meetsSubmitGate } from "../../src/features/worker/submit-gate.ts";
import {
  isValidPayoutAccountNo,
  workerProfileSchema,
} from "../../src/contracts/worker.ts";
import { nepalInstant } from "../../src/lib/time.ts";

const NOW = new Date("2026-12-02T00:00:00Z");

function gateInput(overrides: Partial<Parameters<typeof meetsSubmitGate>[0]> = {}) {
  return {
    documents: [
      { kind: "CITIZENSHIP", status: "PENDING", uploadedAt: NOW },
      { kind: "PROFILE_PHOTO", status: "PENDING", uploadedAt: NOW },
    ],
    payoutMethod: "ESEWA",
    payoutAccountName: "Ram Sharma",
    payoutAccountNo: "9812345678",
    availabilityCount: 1,
    ...overrides,
  };
}

test("submit gate passes with both required kinds uploaded, payout and availability", () => {
  assert.equal(meetsSubmitGate(gateInput()), true);
});

test("submit gate needs citizenship AND profile photo, not just any document", () => {
  assert.equal(
    meetsSubmitGate(
      gateInput({
        documents: [
          { kind: "CITIZENSHIP", status: "PENDING", uploadedAt: NOW },
          { kind: "PAN", status: "VERIFIED", uploadedAt: NOW },
        ],
      }),
    ),
    false,
  );
});

test("an unconfirmed ticket (uploadedAt null) does not count as uploaded", () => {
  assert.equal(
    meetsSubmitGate(
      gateInput({
        documents: [
          { kind: "CITIZENSHIP", status: "PENDING", uploadedAt: null },
          { kind: "PROFILE_PHOTO", status: "PENDING", uploadedAt: NOW },
        ],
      }),
    ),
    false,
  );
});

test("a rejected kind fails, but a newer pending upload of it passes", () => {
  assert.equal(
    meetsSubmitGate(
      gateInput({
        documents: [
          { kind: "CITIZENSHIP", status: "REJECTED", uploadedAt: NOW },
          { kind: "PROFILE_PHOTO", status: "PENDING", uploadedAt: NOW },
        ],
      }),
    ),
    false,
  );
  assert.equal(
    meetsSubmitGate(
      gateInput({
        documents: [
          { kind: "CITIZENSHIP", status: "REJECTED", uploadedAt: NOW },
          { kind: "CITIZENSHIP", status: "PENDING", uploadedAt: NOW },
          { kind: "PROFILE_PHOTO", status: "PENDING", uploadedAt: NOW },
        ],
      }),
    ),
    true,
  );
});

test("without an uploadedAt field the gate falls back to kind present + not rejected", () => {
  assert.equal(
    meetsSubmitGate(
      gateInput({
        documents: [
          { kind: "CITIZENSHIP", status: "PENDING" },
          { kind: "PROFILE_PHOTO", status: "VERIFIED" },
        ],
      }),
    ),
    true,
  );
  assert.equal(
    meetsSubmitGate(
      gateInput({
        documents: [
          { kind: "CITIZENSHIP", status: "REJECTED" },
          { kind: "PROFILE_PHOTO", status: "PENDING" },
        ],
      }),
    ),
    false,
  );
});

test("submit gate requires payout method, account name (min 2) and number", () => {
  assert.equal(meetsSubmitGate(gateInput({ payoutMethod: null })), false);
  assert.equal(meetsSubmitGate(gateInput({ payoutAccountName: "R" })), false);
  assert.equal(meetsSubmitGate(gateInput({ payoutAccountName: null })), false);
  assert.equal(meetsSubmitGate(gateInput({ payoutAccountNo: "" })), false);
  assert.equal(meetsSubmitGate(gateInput({ payoutAccountNo: null })), false);
});

test("submit gate requires at least one availability row", () => {
  assert.equal(meetsSubmitGate(gateInput({ availabilityCount: 0 })), false);
});

test("payout account formats follow the method", () => {
  assert.equal(isValidPayoutAccountNo("ESEWA", "9812345678"), true);
  assert.equal(isValidPayoutAccountNo("KHALTI", "9712345678"), true);
  assert.equal(isValidPayoutAccountNo("ESEWA", "981234567"), false);
  assert.equal(isValidPayoutAccountNo("ESEWA", "98123abcde"), false);
  assert.equal(isValidPayoutAccountNo("BANK", "12345678"), true);
  assert.equal(isValidPayoutAccountNo("BANK", "ABC123456789012345"), true);
  assert.equal(isValidPayoutAccountNo("BANK", "1234567"), false);
  assert.equal(isValidPayoutAccountNo("BANK", "12345678901234567890123456"), false);
  assert.equal(isValidPayoutAccountNo("BANK", "1234-5678"), false);
  assert.equal(isValidPayoutAccountNo(null, "9812345678"), true);
  assert.equal(isValidPayoutAccountNo(null, "12345678"), true);
  assert.equal(isValidPayoutAccountNo(null, "12345"), false);
});

test("profile schema rejects an account number in the wrong format for its method", () => {
  assert.equal(
    workerProfileSchema.safeParse({ payoutMethod: "ESEWA", payoutAccountNo: "9812345678" }).success,
    true,
  );
  assert.equal(
    workerProfileSchema.safeParse({ payoutMethod: "ESEWA", payoutAccountNo: "12345678" }).success,
    false,
  );
  assert.equal(
    workerProfileSchema.safeParse({ payoutMethod: "BANK", payoutAccountNo: "12345678" }).success,
    true,
  );
  assert.equal(
    workerProfileSchema.safeParse({ payoutMethod: "BANK", payoutAccountNo: "1234567" }).success,
    false,
  );
  assert.equal(workerProfileSchema.safeParse({ payoutAccountName: "R" }).success, false);
  assert.equal(workerProfileSchema.safeParse({ displayName: "Ram" }).success, true);
});

// 2026-12-02 is a Wednesday (weekday 3); 2026-12-03 is Thursday (4).
const FULL_WEEK = [
  { weekday: 3, startMinute: 0, endMinute: 24 * 60 },
  { weekday: 4, startMinute: 0, endMinute: 24 * 60 },
];

test("coversSlot rejects a slot spanning Nepal midnight", () => {
  assert.equal(
    coversSlot(
      FULL_WEEK,
      nepalInstant("2026-12-02", 16 * 60),
      nepalInstant("2026-12-03", 10 * 60),
    ),
    false,
  );
});

test("coversSlot is seconds-aware at both edges", () => {
  const rows = [{ weekday: 3, startMinute: 8 * 60, endMinute: 18 * 60 }];
  assert.equal(
    coversSlot(rows, nepalInstant("2026-12-02", 16 * 60), nepalInstant("2026-12-02", 18 * 60)),
    true,
  );
  assert.equal(
    coversSlot(
      rows,
      nepalInstant("2026-12-02", 16 * 60),
      new Date(nepalInstant("2026-12-02", 18 * 60).getTime() + 30_000),
    ),
    false,
  );
  assert.equal(
    coversSlot(
      rows,
      new Date(nepalInstant("2026-12-02", 8 * 60).getTime() - 30_000),
      nepalInstant("2026-12-02", 10 * 60),
    ),
    false,
  );
});

test("coversSlot rejects an inverted slot", () => {
  assert.equal(
    coversSlot(
      FULL_WEEK,
      nepalInstant("2026-12-02", 12 * 60),
      nepalInstant("2026-12-02", 10 * 60),
    ),
    false,
  );
});
