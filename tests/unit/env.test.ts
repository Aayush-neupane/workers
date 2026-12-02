import assert from "node:assert/strict";
import test from "node:test";
import { getEnv } from "../../src/lib/env.ts";

test("fails closed without DATABASE_URL", () => {
  delete process.env.DATABASE_URL;
  assert.throws(() => getEnv(), /DATABASE_URL/);
});

test("applies safe defaults once required values are set", () => {
  process.env.DATABASE_URL = "postgresql://user:pass@127.0.0.1:5432/test";
  const env = getEnv();

  assert.equal(env.APP_ORIGIN, "http://localhost:3001");
  assert.equal(env.SMS_DRIVER, "console");
  assert.equal(env.STORAGE_DRIVER, "local");
});
