import assert from "node:assert/strict";
import test from "node:test";
import { festivalFor } from "../../src/features/marketing/festivals.ts";

test("festival band follows the gazetted windows", () => {
  assert.equal(festivalFor(new Date("2026-12-05T00:00:00Z")), null);
  assert.deepEqual(festivalFor(new Date("2026-10-10T00:00:00Z")), {
    festival: "dashain",
    daysToPeak: 11,
  });
  assert.deepEqual(festivalFor(new Date("2026-10-21T00:00:00Z")), {
    festival: "dashain",
    daysToPeak: 0,
  });
  assert.deepEqual(festivalFor(new Date("2026-11-01T00:00:00Z")), {
    festival: "tihar",
    daysToPeak: 7,
  });
});
