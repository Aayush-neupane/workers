import assert from "node:assert/strict";
import test from "node:test";
import type { BookingStatus } from "@prisma/client";
import {
  ACTIVE_STATUSES,
  TERMINAL_STATUSES,
  assertTransition,
  canTransition,
  customerMayCancel,
  isActive,
  isTerminal,
} from "../../src/features/booking/state.ts";

const ALL: BookingStatus[] = [
  "REQUESTED",
  "AWAITING_WORKER",
  "CONFIRMED",
  "EN_ROUTE",
  "IN_PROGRESS",
  "AWAITING_CONFIRMATION",
  "COMPLETED",
  "CANCELLED",
  "DISPUTED",
  "NO_SHOW",
  "EXPIRED",
];

const ALLOWED: [BookingStatus, BookingStatus][] = [
  ["REQUESTED", "AWAITING_WORKER"],
  ["REQUESTED", "CANCELLED"],
  ["REQUESTED", "EXPIRED"],
  ["AWAITING_WORKER", "CONFIRMED"],
  ["AWAITING_WORKER", "CANCELLED"],
  ["AWAITING_WORKER", "EXPIRED"],
  ["CONFIRMED", "EN_ROUTE"],
  ["CONFIRMED", "CANCELLED"],
  ["CONFIRMED", "NO_SHOW"],
  ["EN_ROUTE", "IN_PROGRESS"],
  ["EN_ROUTE", "CANCELLED"],
  ["EN_ROUTE", "NO_SHOW"],
  ["IN_PROGRESS", "AWAITING_CONFIRMATION"],
  ["IN_PROGRESS", "CANCELLED"],
  ["AWAITING_CONFIRMATION", "COMPLETED"],
  ["AWAITING_CONFIRMATION", "CANCELLED"],
  ["COMPLETED", "DISPUTED"],
  ["DISPUTED", "COMPLETED"],
  ["DISPUTED", "CANCELLED"],
];

test("every allowed edge is accepted", () => {
  for (const [from, to] of ALLOWED) {
    assert.equal(canTransition(from, to), true, `${from} -> ${to} should be allowed`);
    assert.doesNotThrow(() => assertTransition(from, to));
  }
});

test("every other edge is rejected", () => {
  const allowed = new Set(ALLOWED.map(([from, to]) => `${from}:${to}`));
  let rejected = 0;

  for (const from of ALL) {
    for (const to of ALL) {
      if (from === to) {
        assert.equal(canTransition(from, to), false, `${from} -> ${from} must be rejected`);
        rejected += 1;
        continue;
      }
      if (allowed.has(`${from}:${to}`)) continue;
      assert.equal(canTransition(from, to), false, `${from} -> ${to} must be rejected`);
      assert.throws(() => assertTransition(from, to));
      rejected += 1;
    }
  }

  assert.ok(rejected > 80, `expected many rejected edges, saw ${rejected}`);
});

test("terminal states do not move except a completed job being disputed", () => {
  for (const status of TERMINAL_STATUSES) {
    for (const to of ALL) {
      const allowed = status === "COMPLETED" && to === "DISPUTED";
      assert.equal(canTransition(status, to), allowed, `${status} -> ${to}`);
    }
    assert.equal(isTerminal(status), true);
    assert.equal(isActive(status), false);
    assert.equal(customerMayCancel(status), false);
  }
});

test("a completed job cannot be cancelled or reviewed twice", () => {
  assert.equal(canTransition("COMPLETED", "CANCELLED"), false);
  assert.equal(canTransition("COMPLETED", "COMPLETED"), false);
});

test("active statuses are exactly the pre-completion ones", () => {
  const expected = ALL.filter(
    (status) => !TERMINAL_STATUSES.includes(status) && status !== "DISPUTED",
  );
  assert.deepEqual(new Set(ACTIVE_STATUSES), new Set(expected));
  assert.equal(isActive("DISPUTED"), false);
  assert.equal(isActive("COMPLETED"), false);
});

test("customers may cancel only before work starts", () => {
  assert.equal(customerMayCancel("REQUESTED"), true);
  assert.equal(customerMayCancel("AWAITING_WORKER"), true);
  assert.equal(customerMayCancel("CONFIRMED"), true);
  assert.equal(customerMayCancel("EN_ROUTE"), false);
  assert.equal(customerMayCancel("IN_PROGRESS"), false);
});
