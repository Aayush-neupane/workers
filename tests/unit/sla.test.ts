import assert from "node:assert/strict";
import test from "node:test";
import { SLA_MINUTES, slaBreached } from "../../src/features/booking/sla-rules.ts";

test("SLA breaches after two hours", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  assert.equal(slaBreached(new Date("2026-12-05T09:59:00Z"), now), true);
  assert.equal(slaBreached(new Date("2026-12-05T10:00:01Z"), now), false);
  assert.equal(SLA_MINUTES, 120);
});

test("exactly 120m00s is not yet a breach (strictly-greater semantics)", () => {
  const created = new Date("2026-12-05T10:00:00.000Z");
  assert.equal(slaBreached(created, new Date("2026-12-05T12:00:00.000Z")), false);
  assert.equal(slaBreached(created, new Date("2026-12-05T12:00:00.001Z")), true);
});
