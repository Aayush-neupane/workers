import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import * as envModule from "../../src/lib/env.ts";

// __resetEnvCache is the lib agent's test seam; read it defensively so this
// file still loads if the export is absent (cache then leaks between cases).
const resetCache = (envModule as { __resetEnvCache?: () => void }).__resetEnvCache;
const { getEnv } = envModule;

const STRONG_AUTH = "aB3$xY9!qW7#eR5&tY2*uI8(oP1)sD4fG6hJ";
const MANAGED = [
  "NODE_ENV", "APP_ORIGIN", "DATABASE_URL", "DATABASE_URL_DIRECT", "AUTH_SECRET",
  "SMS_DRIVER", "SPARROW_TOKEN", "SPARROW_SENDER_ID", "EMAIL_DRIVER",
  "RESEND_API_KEY", "RESEND_FROM", "STORAGE_DRIVER", "PAYMENT_DRIVER",
  "PAYMENT_WEBHOOK_SECRET", "PAYMENT_CHECKOUT_URL", "CRON_SECRET", "DEV_LOGIN", "DEMO_LOGIN",
] as const;

let snapshot: NodeJS.ProcessEnv;

function setEnv(key: string, value: string): void {
  process.env[key] = value;
}

function validBase(): void {
  for (const key of MANAGED) delete process.env[key];
  setEnv("NODE_ENV", "development");
  process.env.DATABASE_URL = "postgresql://user:pass@127.0.0.1:5432/test";
  process.env.AUTH_SECRET = STRONG_AUTH;
}

function validProduction(): void {
  validBase();
  setEnv("NODE_ENV", "production");
  process.env.APP_ORIGIN = "https://example.test";
  process.env.CRON_SECRET = "cron-secret-value-123456";
  process.env.SMS_DRIVER = "sparrow";
  process.env.SPARROW_TOKEN = "sparrow-token-test";
  process.env.SPARROW_SENDER_ID = "SajiloDMK";
  process.env.EMAIL_DRIVER = "resend";
  process.env.RESEND_API_KEY = "resend-key-test";
  process.env.RESEND_FROM = "no-reply@example.test";
}

describe("environment contract", () => {
  beforeEach(() => {
    snapshot = { ...process.env };
    resetCache?.();
    validBase();
  });

  afterEach(() => {
    for (const key of Object.keys(process.env)) delete process.env[key];
    Object.assign(process.env, snapshot);
    resetCache?.();
  });

  it("fails closed without DATABASE_URL", () => {
    delete process.env.DATABASE_URL;
    assert.throws(() => getEnv(), /DATABASE_URL/);
  });

  it("applies safe defaults once required values are set", () => {
    const env = getEnv();
    assert.equal(env.APP_ORIGIN, "http://localhost:3001");
    assert.equal(env.SMS_DRIVER, "console");
    assert.equal(env.STORAGE_DRIVER, "local");
  });

  it("requires CRON_SECRET in production", () => {
    validProduction();
    delete process.env.CRON_SECRET;
    assert.throws(() => getEnv(), /CRON_SECRET/);
  });

  it("accepts a fully configured production environment", () => {
    validProduction();
    assert.equal(getEnv().NODE_ENV, "production");
  });

  it("rejects AUTH_SECRET shorter than 32 characters", () => {
    process.env.AUTH_SECRET = "too-short-secret";
    assert.throws(() => getEnv(), /AUTH_SECRET/);
  });

  it("requires a 16+ character payment webhook secret when PAYMENT_DRIVER=hmac", () => {
    process.env.PAYMENT_DRIVER = "hmac";
    process.env.PAYMENT_CHECKOUT_URL = "https://example.test/pay";
    assert.throws(() => getEnv(), /PAYMENT_WEBHOOK_SECRET/);

    resetCache?.();
    process.env.PAYMENT_WEBHOOK_SECRET = "short";
    assert.throws(() => getEnv(), /PAYMENT_WEBHOOK_SECRET/);
  });

  it("rejects STORAGE_DRIVER=r2 (not implemented)", () => {
    process.env.STORAGE_DRIVER = "r2";
    assert.throws(() => getEnv(), /STORAGE_DRIVER/);
  });

  it("forbids DEV_LOGIN in production", () => {
    validProduction();
    process.env.DEV_LOGIN = "1";
    assert.throws(() => getEnv(), /DEV_LOGIN/);
  });

  it("forbids DEMO_LOGIN in production", () => {
    validProduction();
    process.env.DEMO_LOGIN = "1";
    assert.throws(() => getEnv(), /DEMO_LOGIN/);
  });
});
