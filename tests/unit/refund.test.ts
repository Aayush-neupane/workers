import assert from "node:assert/strict";
import test from "node:test";
import {
  refundCommissionPaisa,
  remainingCommissionPaisa,
} from "../../src/features/payments/refund.ts";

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

test("a refund adjustment reduces the open commission and never goes below zero", () => {
  assert.equal(remainingCommissionPaisa(7500, 0), 7500);
  assert.equal(remainingCommissionPaisa(7500, -3750), 3750);
  assert.equal(remainingCommissionPaisa(7500, -7500), 0);
  assert.equal(remainingCommissionPaisa(7500, -9000), 0);
});

test("odd amounts round once, half-up (333 paisa at 1500bps = 49.95 -> 50)", () => {
  assert.equal(
    refundCommissionPaisa({ refundPaisa: 333, commissionBps: 1500, remainingCommissionPaisa: 7500 }),
    50,
  );
  // Exact half rounds up: 10 * 1500 / 10000 = 1.5 -> 2.
  assert.equal(
    refundCommissionPaisa({ refundPaisa: 10, commissionBps: 1500, remainingCommissionPaisa: 7500 }),
    2,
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
