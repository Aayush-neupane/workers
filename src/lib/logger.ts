/**
 * Structured JSON logging with PII redaction.
 *
 * Never log phone numbers, OTPs, completion codes, addresses, tokens, KYC
 * keys or payment payloads. Redaction is by key name and is applied to
 * nested objects, so a careless `log({ booking })` cannot leak. String
 * values are also scrubbed for phones, emails, long tokens and signed-URL
 * parameters, so free text ("user 98... said...") cannot leak either.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export type LogFields = Record<string, unknown>;

export const REDACTED = "[redacted]";

const SENSITIVE_KEY =
  /(phone|msisdn|otp|code|address|token|authorization|cookie|kyc|secret|password|card|email|name|payout|accountno|storagekey|reviewnote|body|text|message|recipient|url|href|signature|session|document|account|mobileno|completioncode)/i;

/** Whole camelCase segments that are sensitive on their own: `sig`, `key`,
 * `auth`, `pin`, `ip`. Segment matching anchors bare `ip` so `subscriptionId`
 * and `description` (which merely contain the letters) stay readable. */
const SENSITIVE_SEGMENTS = new Set(["sig", "key", "auth", "pin", "ip"]);

export function isSensitiveKey(key: string): boolean {
  if (SENSITIVE_KEY.test(key)) return true;
  const segments = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .split(" ")
    .filter(Boolean);
  return segments.some((segment) => SENSITIVE_SEGMENTS.has(segment));
}

/** Scrub phone numbers, emails, tokens and signed-URL params from free text. */
export function scrubText(text: string): string {
  return text
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, `Bearer ${REDACTED}`)
    .replace(
      /([?&](?:sig|signature|token|access_token|auth|key|code|otp|password|secret)=)[^&\s"'`]+/gi,
      `$1${REDACTED}`,
    )
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b/g, REDACTED)
    .replace(
      /(otp|code|pin|phone|token|secret|password)(\s*(?:is|:|=)\s*)(\d{3,8}|[A-Za-z0-9._-]{16,})/gi,
      `$1$2${REDACTED}`,
    )
    .replace(/(?<![\d+])(?:\+?977[\s-]?)?98\d{8}(?!\d)/g, REDACTED)
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, REDACTED)
    .replace(/\b(?=[A-Za-z0-9+/=_]*\d)(?=[A-Za-z0-9+/=_]*[A-Za-z])[A-Za-z0-9+/=_]{32,}\b/g, REDACTED);
}

function redactValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (depth > 6) return "[truncated]";
  if (typeof value === "string") return scrubText(value);
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "symbol" || typeof value === "function") return `[${typeof value}]`;
  if (value instanceof Error) {
    try {
      return { name: value.name, message: scrubText(String(value.message)) };
    } catch {
      return { name: "Error", message: REDACTED };
    }
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) return "[circular]";
    seen.add(value);
    try {
      return value.map((entry) => {
        try {
          return redactValue(entry, depth + 1, seen);
        } catch {
          return REDACTED;
        }
      });
    } finally {
      seen.delete(value);
    }
  }
  if (value !== null && typeof value === "object") {
    if (seen.has(value)) return "[circular]";
    seen.add(value);
    try {
      return redactObject(value as Record<string, unknown>, depth + 1, seen);
    } finally {
      seen.delete(value);
    }
  }
  return value;
}

export function redactObject(
  input: Record<string, unknown>,
  depth = 0,
  seen: WeakSet<object> = new WeakSet(),
): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  if (!input || typeof input !== "object") return output;
  for (const key of Object.keys(input)) {
    try {
      output[key] = isSensitiveKey(key) ? REDACTED : redactValue(input[key], depth + 1, seen);
    } catch {
      output[key] = REDACTED;
    }
  }
  return output;
}

function serialise(level: LogLevel, event: string, fields: LogFields, requestId?: string): string {
  try {
    const redacted = redactObject(fields ?? {});
    // System fields win: a caller-supplied level/event/requestId/time must
    // never override (or drop) the envelope.
    delete redacted.level;
    delete redacted.event;
    delete redacted.requestId;
    delete redacted.time;
    return JSON.stringify({
      level,
      event,
      ...(requestId ? { requestId } : {}),
      ...redacted,
      time: new Date().toISOString(),
    });
  } catch {
    return JSON.stringify({ level, event, time: new Date().toISOString() });
  }
}

export type Logger = {
  debug: (event: string, fields?: LogFields) => void;
  info: (event: string, fields?: LogFields) => void;
  warn: (event: string, fields?: LogFields) => void;
  error: (event: string, fields?: LogFields) => void;
};

export function createLogger(requestId?: string): Logger {
  const write = (level: LogLevel, event: string, fields: LogFields = {}) => {
    try {
      const line = serialise(level, event, fields ?? {}, requestId);
      if (level === "error" || level === "warn") {
        process.stderr.write(`${line}\n`);
        return;
      }
      process.stdout.write(`${line}\n`);
    } catch {
      // Logging must never throw into the caller.
    }
  };

  return {
    debug: (event, fields) => write("debug", event, fields),
    info: (event, fields) => write("info", event, fields),
    warn: (event, fields) => write("warn", event, fields),
    error: (event, fields) => write("error", event, fields),
  };
}
