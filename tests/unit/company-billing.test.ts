import assert from "node:assert/strict";
import test from "node:test";
import { previousNepalMonth } from "../../src/features/admin/company-rules.ts";

test("the billing month is the previous Nepal month", () => {
  const { start, end } = previousNepalMonth(new Date("2026-12-11T10:00:00+05:45"));
  assert.equal(start.toISOString(), "2026-10-31T18:15:00.000Z"); // Nov 1, 00:00 Nepal
  assert.equal(end.toISOString(), "2026-11-30T18:15:00.000Z"); // Dec 1, 00:00 Nepal
});

test("on the 1st at 00:00 Nepal the just-ended month is billed", () => {
  const { start, end } = previousNepalMonth(new Date("2026-12-01T00:00:00+05:45"));
  assert.equal(start.toISOString(), "2026-10-31T18:15:00.000Z"); // Nov 1, 00:00 Nepal
  assert.equal(end.toISOString(), "2026-11-30T18:15:00.000Z"); // Dec 1, 00:00 Nepal
});

test("leap February bills in full (Mar 2028 bills Feb 2028, 29 days)", () => {
  const { start, end } = previousNepalMonth(new Date("2028-03-15T10:00:00+05:45"));
  assert.equal(start.toISOString(), "2028-01-31T18:15:00.000Z"); // Feb 1, 00:00 Nepal
  assert.equal(end.toISOString(), "2028-02-29T18:15:00.000Z"); // Mar 1, 00:00 Nepal
});

test("January bills December of the year before", () => {
  const { start, end } = previousNepalMonth(new Date("2027-01-05T10:00:00+05:45"));
  assert.equal(start.toISOString(), "2026-11-30T18:15:00.000Z"); // Dec 1, 00:00 Nepal
  assert.equal(end.toISOString(), "2026-12-31T18:15:00.000Z"); // Jan 1, 00:00 Nepal
});
