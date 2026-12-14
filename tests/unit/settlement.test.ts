import assert from "node:assert/strict";
import test from "node:test";
import { openBalancePaisa, selectFifoSettlement, effectiveCommissionPaisa, payoutNetPaisa } from "../../src/features/admin/settlement.ts";

const day = (offset: number) => new Date(Date.UTC(2026, 11, 1 + offset));

const rows = [
  { id: "b", commissionPaisa: 3000, createdAt: day(1) },
  { id: "a", commissionPaisa: 1000, createdAt: day(0) },
  { id: "c", commissionPaisa: 500, createdAt: day(2) },
];

test("open balance adds every unsettled row", () => {
  assert.equal(openBalancePaisa(rows), 4500);
  assert.equal(openBalancePaisa([]), 0);
});

test("selects the oldest rows first", () => {
  const selection = selectFifoSettlement(rows, 4000);
  assert.deepEqual(
    selection.rows.map((row) => row.id),
    ["a", "b"],
  );
  assert.equal(selection.totalPaisa, 4000);
});

test("settling the whole balance takes every row", () => {
  const selection = selectFifoSettlement(rows, 4500);
  assert.equal(selection.rows.length, 3);
});

test("refuses a settlement above the open balance", () => {
  assert.throws(
    () => selectFifoSettlement(rows, 4501),
    /cannot exceed the open balance/,
  );
});

test("refuses a part-row amount and names the nearest boundary", () => {
  assert.throws(() => selectFifoSettlement(rows, 1500), /next valid amount is Rs 40/);
});

test("refuses zero, negative, or fractional amounts", () => {
  for (const amount of [0, -100, 12.5]) {
    assert.throws(() => selectFifoSettlement(rows, amount), /above zero/);
  }
});

test("refuses to settle when nothing is open", () => {
  assert.throws(() => selectFifoSettlement([], 100), /no open commission/);
});

test("a refund reduces the effective row and never below zero", () => {
  assert.equal(effectiveCommissionPaisa(22500, -11250), 11250);
  assert.equal(effectiveCommissionPaisa(22500, -22500), 0);
  assert.equal(effectiveCommissionPaisa(22500, -30000), 0);
});

test("FIFO settles refund-adjusted rows and skips zero rows", () => {
  const adjusted = [
    { id: "a", commissionPaisa: effectiveCommissionPaisa(1000, -1000), createdAt: day(0) },
    { id: "b", commissionPaisa: effectiveCommissionPaisa(3000, -1000), createdAt: day(1) },
    { id: "c", commissionPaisa: effectiveCommissionPaisa(500, 0), createdAt: day(2) },
  ];
  assert.equal(openBalancePaisa(adjusted), 2500);

  const selection = selectFifoSettlement(adjusted, 2500);
  assert.deepEqual(
    selection.rows.map((row) => row.id),
    ["a", "b", "c"],
  );
  assert.equal(selection.totalPaisa, 2500);
});

test("a monthly payout is gross minus the effective commission", () => {
  assert.equal(payoutNetPaisa(10_000, 1_500, 0), 8_500);
  assert.equal(payoutNetPaisa(10_000, 1_500, -500), 9_000);
  assert.equal(payoutNetPaisa(10_000, 1_500, -20_000), 10_000);
  assert.equal(payoutNetPaisa(0, 0, 0), 0);
});
