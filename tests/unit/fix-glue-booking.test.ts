import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = join(import.meta.dirname, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

test("admin unassigned GET uses the pure list and never advances offers", () => {
  const route = read("src/app/api/v1/admin/bookings/unassigned/route.ts");
  assert.match(route, /listUnassignedBookings\(\)/);
  assert.doesNotMatch(route, /\blistUnassigned\(\)/);
});

test("listUnassignedBookings is a pure slotStart-ordered read; listUnassigned still advances", () => {
  const dispatch = read("src/features/booking/dispatch.ts");
  const pure = dispatch.slice(
    dispatch.indexOf("export async function listUnassignedBookings()"),
    dispatch.indexOf("export async function listUnassigned()"),
  );
  assert.match(pure, /orderBy: \[\{ slotStart: "asc" \}/);
  assert.doesNotMatch(pure, /offerNext/);

  const wrapper = dispatch.slice(dispatch.indexOf("export async function listUnassigned()"));
  assert.match(wrapper, /await offerNext\(row\.id\)/);
  assert.match(wrapper, /return listUnassignedBookings\(\)/);
});

test("voiding a completed booking reverses completedJobs with a floor of 0", () => {
  const booking = read("src/features/booking/booking.ts");
  assert.match(
    booking,
    /workerProfile\.updateMany\(\{\s*where: \{ id: booking\.ledger\.workerId, completedJobs: \{ gt: 0 \} \},\s*data: \{ completedJobs: \{ decrement: 1 \} \}/,
  );
});
