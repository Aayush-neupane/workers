import assert from "node:assert/strict";
import test from "node:test";
import { directionsUrl } from "../../src/lib/maps.ts";

test("builds a Damak-scoped maps search URL", () => {
  const url = directionsUrl("Ward 5, Milan Chowk");
  assert.ok(url.startsWith("https://www.google.com/maps/search/?api=1&query="));
  assert.ok(url.includes(encodeURIComponent("Ward 5, Milan Chowk, Damak, Jhapa, Nepal")));
});

test("trims the address", () => {
  assert.ok(directionsUrl("  Ward 1  ").includes(encodeURIComponent("Ward 1, Damak, Jhapa, Nepal")));
});
