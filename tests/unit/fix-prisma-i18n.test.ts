import assert from "node:assert/strict";
import test from "node:test";
import { defaultWorkerLocale } from "../../src/i18n/locale-default.ts";
import { mergeDict } from "../../src/i18n/merge.ts";

test("merge arrays map to the longer length", () => {
  const merged = mergeDict(["एक", "दुई", "तीन"], ["one", "two"]) as string[];
  assert.deepEqual(merged, ["एक", "दुई", "तीन"]);
});

test("merge falls back on whitespace-only primary strings", () => {
  assert.equal(mergeDict("   ", "fallback"), "fallback");
  assert.equal(mergeDict("", "fallback"), "fallback");
  assert.equal(mergeDict("नेपाली", "fallback"), "नेपाली");
});

test("worker default treats region-tagged cookies as an explicit choice", () => {
  assert.equal(defaultWorkerLocale("/worker/jobs", "ne-NP"), null);
  assert.equal(defaultWorkerLocale("/worker/jobs", "EN"), null);
  assert.equal(defaultWorkerLocale("/worker/jobs", undefined), "ne");
  assert.equal(defaultWorkerLocale("/bookings", undefined), null);
});
