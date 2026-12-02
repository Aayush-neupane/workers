import assert from "node:assert/strict";
import test from "node:test";
import { refundCommissionPaisa } from "../../src/features/payments/refund.ts";

test("full refund returns the full commission", () => {
  assert.equal(
    refundCommissionPaisa({ refundPaisa: 50_000, commissionBps: 1500, remainingCommissionPaisa: 7500 }),
    7500,
  );
});

test("partial refund rounds once and caps at the remaining commission", () => {
  assert.equal(
    refundCommissionPaisa({ refundPaisa: 25_000, commissionBps: 1500, remainingCommissionPaisa: 7500 }),
    3750,
  );
  assert.equal(
    refundCommissionPaisa({ refundPaisa: 100, commissionBps: 1500, remainingCommissionPaisa: 1 }),
    1,
  );
});

test("no refund or no remaining commission changes nothing", () => {
  assert.equal(
    refundCommissionPaisa({ refundPaisa: 0, commissionBps: 1500, remainingCommissionPaisa: 7500 }),
    0,
  );
  assert.equal(
    refundCommissionPaisa({ refundPaisa: 500, commissionBps: 1500, remainingCommissionPaisa: 0 }),
    0,
  );
});
