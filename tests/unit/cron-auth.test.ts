import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { assertCron } from "../../src/lib/cron.ts";
import * as envModule from "../../src/lib/env.ts";

const resetCache = (envModule as { __resetEnvCache?: () => void }).__resetEnvCache;
const SECRET = "cron-secret-value-123456";

let snapshot: NodeJS.ProcessEnv;

function requestWith(header: string | null): Request {
  return new Request("http://127.0.0.1/api/v1/jobs/outbox", {
    method: "POST",
    headers: header === null ? {} : { authorization: header },
  });
}

function assertStatus(fn: () => void, status: number): void {
  assert.throws(fn, (error: unknown) => {
    assert.equal((error as { status?: unknown }).status, status);
    return true;
  });
}

describe("assertCron", () => {
  beforeEach(() => {
    snapshot = { ...process.env };
    resetCache?.();
    process.env["NODE_ENV" as string] = "test";
    process.env.DATABASE_URL = "postgresql://user:pass@127.0.0.1:5432/test";
    process.env.AUTH_SECRET = "aB3$xY9!qW7#eR5&tY2*uI8(oP1)sD4fG6hJ";
    process.env.CRON_SECRET = SECRET;
  });

  afterEach(() => {
    for (const key of Object.keys(process.env)) delete process.env[key];
    Object.assign(process.env, snapshot);
    resetCache?.();
  });

  it("accepts the correct bearer secret", () => {
    assert.doesNotThrow(() => assertCron(requestWith(`Bearer ${SECRET}`)));
  });

  it("rejects a missing Authorization header", () => {
    assertStatus(() => assertCron(requestWith(null)), 401);
  });

  it("rejects a wrong-length secret", () => {
    assertStatus(() => assertCron(requestWith("Bearer short")), 401);
  });

  it("rejects a wrong secret of the same length", () => {
    const wrong = `${SECRET.slice(0, -1)}X`;
    assertStatus(() => assertCron(requestWith(`Bearer ${wrong}`)), 401);
  });

  it("fails closed (500) when CRON_SECRET is not configured", () => {
    delete process.env.CRON_SECRET;
    resetCache?.();
    assertStatus(() => assertCron(requestWith(`Bearer ${SECRET}`)), 500);
  });
});
