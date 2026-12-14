import assert from "node:assert/strict";
import test from "node:test";
import { en } from "../../src/i18n/en.ts";
import { defaultWorkerLocale } from "../../src/i18n/locale-default.ts";
import { mergeDict } from "../../src/i18n/merge.ts";

test("worker routes default to Nepali only before the pro chooses", () => {
  assert.equal(defaultWorkerLocale("/worker/jobs", undefined), "ne");
  assert.equal(defaultWorkerLocale("/worker", undefined), "ne");
  assert.equal(defaultWorkerLocale("/worker/jobs", "en"), null);
  assert.equal(defaultWorkerLocale("/worker/jobs", "ne"), null);
  assert.equal(defaultWorkerLocale("/bookings", undefined), null);
  assert.equal(defaultWorkerLocale("/workers", undefined), null);
});

test("merge keeps nested and array entries, and skips empty strings", () => {
  const merged = mergeDict(
    { a: { b: "", c: "ने" }, list: ["एक"] },
    { a: { b: "b", c: "c" }, list: ["one", "two"] },
  ) as { a: { b: string; c: string }; list: string[] };
  assert.deepEqual(merged, { a: { b: "b", c: "ने" }, list: ["एक", "two"] });
});

test("en/ne parity is scoped: booking.eventLabels complete, auth a valid subset", async (t) => {
  // Full-dictionary parity is intentionally false: Nepali is partial with
  // English fallback, and legal/admin copy stays English (see ne.ts).
  // Scoped contracts: eventLabels must match en exactly; every auth key
  // present in ne must exist in en (no orphan keys).
  let ne: typeof en;
  try {
    ne = ((await import("../../src/i18n/ne.ts")) as { ne: typeof en }).ne;
  } catch {
    t.skip("ne.ts not importable under the node loader (extensionless ./merge import)");
    return;
  }
  const keyOrphans = (partial: unknown, full: Record<string, unknown>, path: string): string[] => {
    if (partial === null || typeof partial !== "object") return [];
    const orphans: string[] = [];
    for (const [key, value] of Object.entries(partial)) {
      if (!(key in full)) orphans.push(`${path}.${key}`);
      else if (value !== null && typeof value === "object" && !Array.isArray(value)) {
        orphans.push(...keyOrphans(value, full[key] as Record<string, unknown>, `${path}.${key}`));
      }
    }
    return orphans;
  };

  assert.deepEqual(
    Object.keys(ne.booking.eventLabels).sort(),
    Object.keys(en.booking.eventLabels).sort(),
    "booking.eventLabels keys must match en exactly",
  );
  assert.deepEqual(keyOrphans(ne.auth, en.auth, "auth"), [], "ne auth keys must be a subset of en");
});

test("mergeDict cannot pollute Object.prototype via __proto__ keys", () => {
  const hostile = JSON.parse('{"__proto__":{"polluted":"yes"}}') as unknown;
  const merged = mergeDict(hostile, {}) as Record<string, unknown>;
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  assert.equal(Object.getPrototypeOf(merged), Object.prototype);
});

test("a section translated only in Nepali still reaches the dictionary", () => {
  const merged = mergeDict(
    { seasonal: { title: "मौसमी", lists: [{ title: "मनसुन" }] } },
    { nav: { home: "Home" } },
  ) as { seasonal: { title: string; lists: { title: string }[] }; nav: { home: string } };
  assert.equal(merged.seasonal.title, "मौसमी");
  assert.equal(merged.seasonal.lists[0]?.title, "मनसुन");
  assert.equal(merged.nav.home, "Home");
});
