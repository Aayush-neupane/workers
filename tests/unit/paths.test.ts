import assert from "node:assert/strict";
import test from "node:test";
import { safeInternalPath } from "../../src/lib/paths.ts";

test("only same-site paths pass", () => {
  assert.equal(safeInternalPath("/bookings/1"), "/bookings/1");
  assert.equal(safeInternalPath("//evil.test"), "/account");
  assert.equal(safeInternalPath("/\\evil.test"), "/account");
  assert.equal(safeInternalPath("https://evil.test"), "/account");
  assert.equal(safeInternalPath("javascript:alert(1)"), "/account");
  assert.equal(safeInternalPath(null, "/"), "/");
});

test("encoded slashes/backslashes in the first segment cannot smuggle a host", () => {
  assert.equal(safeInternalPath("/%2f%2fevil.test"), "/account");
  assert.equal(safeInternalPath("/%2Fevil.test"), "/account");
  assert.equal(safeInternalPath("%2f%2fevil.test"), "/account");
  assert.equal(safeInternalPath("/%5cevil.test"), "/account");
  assert.equal(safeInternalPath("/%5Cevil.test"), "/account");
});

test("whitespace and control prefixes are rejected", () => {
  assert.equal(safeInternalPath(" /bookings"), "/account");
  assert.equal(safeInternalPath("\t/bookings"), "/account");
  assert.equal(safeInternalPath("/%09/evil.test"), "/account");
  assert.equal(safeInternalPath("/bookings\t"), "/account");
});

test("triple-slash and other multi-slash prefixes are rejected", () => {
  assert.equal(safeInternalPath("///evil.test"), "/account");
  assert.equal(safeInternalPath("////evil.test"), "/account");
});
