import assert from "node:assert/strict";
import test from "node:test";
import { BookingEventType } from "@prisma/client";
import { en } from "../../src/i18n/en.ts";

test("every booking event type has a timeline label", () => {
  const labels = en.booking.eventLabels as Record<string, string>;
  for (const type of Object.values(BookingEventType)) {
    assert.ok(
      typeof labels[type] === "string" && labels[type].length > 0,
      `missing eventLabels.${type}`,
    );
  }
});
