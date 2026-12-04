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
