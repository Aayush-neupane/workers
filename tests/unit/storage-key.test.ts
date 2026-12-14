import assert from "node:assert/strict";
import test from "node:test";
import { assertSafeStorageKey } from "../../src/lib/storage-key.ts";

test("accepts server-generated keys", () => {
  assert.doesNotThrow(() => assertSafeStorageKey("kyc/abc123/photo-1.bin"));
  assert.doesNotThrow(() => assertSafeStorageKey("support/user1/ticket2/token.bin"));
  assert.doesNotThrow(() => assertSafeStorageKey("photos/w1/before.bin"));
});

test("rejects traversal, absolute and empty keys", () => {
  for (const key of ["", "../escape.bin", "kyc/../../etc/passwd", "/abs.bin", "kyc\\win.bin", ".."]) {
    assert.throws(() => assertSafeStorageKey(key), /That file does not exist/);
  }
});

test("rejects encoded traversal, encoded-slash traversal and NUL bytes", () => {
  for (const key of [
    "kyc/%2e%2e/escape.bin",
    "kyc/%2E%2E%2fescape.bin",
    "kyc/..%2fescape.bin",
    "a/%252e%252e/x",
    "%00",
    "a\u0000b.bin",
  ]) {
    assert.throws(() => assertSafeStorageKey(key), /That file does not exist/, key);
  }
});

test("dot segments and double slashes cannot escape the root (impl accepts, resolves inside)", () => {
  // Only ".." segments can climb out; "." and empty segments stay inside
  // the upload root, so the current impl accepts them.
  assert.doesNotThrow(() => assertSafeStorageKey("a/./b.bin"));
  assert.doesNotThrow(() => assertSafeStorageKey("a//b.bin"));
  assert.doesNotThrow(() => assertSafeStorageKey("a..b/c.bin"));
});
