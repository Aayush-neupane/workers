/**
 * Structured JSON logging with PII redaction.
 *
 * Never log phone numbers, OTPs, completion codes, addresses, tokens, KYC
 * keys or payment payloads. Redaction is by key name and is applied to
 * nested objects, so a careless `log({ booking })` cannot leak.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export type LogFields = Record<string, unknown>;

export const REDACTED = "[redacted]";

const SENSITIVE_KEY =
  /(phone|msisdn|otp|code|address|token|authorization|cookie|kyc|secret|password|card|pin|email|name|payout|accountno|storagekey|reviewnote|ip)/i;

function redactValue(value: unknown, depth: number): unknown {
  if (depth > 6) return "[truncated]";
  if (value instanceof Error) {
    return { name: value.name, message: value.message };
  }
  if (Array.isArray(value)) {
    return value.map((entry) => redactValue(entry, depth + 1));
  }
  if (value !== null && typeof value === "object") {
    return redactObject(value as Record<string, unknown>, depth + 1);
  }
  return value;
}

export function redactObject(input: Record<string, unknown>, depth = 0): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    output[key] = SENSITIVE_KEY.test(key) ? REDACTED : redactValue(value, depth + 1);
  }
  return output;
}

function serialise(level: LogLevel, event: string, fields: LogFields, requestId?: string): string {
  return JSON.stringify({
    level,
    event,
    ...(requestId ? { requestId } : {}),
    ...redactObject(fields),
    time: new Date().toISOString(),
  });
}

export type Logger = {
  debug: (event: string, fields?: LogFields) => void;
  info: (event: string, fields?: LogFields) => void;
  warn: (event: string, fields?: LogFields) => void;
  error: (event: string, fields?: LogFields) => void;
};

export function createLogger(requestId?: string): Logger {
  const write = (level: LogLevel, event: string, fields: LogFields = {}) => {
    const line = serialise(level, event, fields, requestId);
    if (level === "error" || level === "warn") {
      process.stderr.write(`${line}\n`);
      return;
    }
    process.stdout.write(`${line}\n`);
  };

  return {
    debug: (event, fields) => write("debug", event, fields),
    info: (event, fields) => write("info", event, fields),
    warn: (event, fields) => write("warn", event, fields),
    error: (event, fields) => write("error", event, fields),
  };
}
