import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** RFC 4648 base32 (no padding) — the format authenticator apps expect. */

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const character of clean) {
    const index = ALPHABET.indexOf(character);
    if (index === -1) throw new Error("Invalid base32 character");

    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

export function generateTotpSecret(bytes = 20): string {
  return base32Encode(randomBytes(bytes));
}

/** RFC 6238 TOTP (SHA-1, 30 s step) — compatible with Google Authenticator. */
export function totpCode(
  secretBase32: string,
  options: { digits?: number; step?: number; timestamp?: number } = {},
): string {
  const digits = options.digits ?? 6;
  const step = options.step ?? 30;
  const timestamp = options.timestamp ?? Date.now();

  const counter = Math.floor(timestamp / 1000 / step);
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter % 2 ** 32, 4);

  const hmac = createHmac("sha1", base32Decode(secretBase32)).update(buffer).digest();
  const byteAt = (index: number) => hmac[index] ?? 0;

  const offset = byteAt(hmac.length - 1) & 0x0f;
  const binary =
    ((byteAt(offset) & 0x7f) << 24) |
    ((byteAt(offset + 1) & 0xff) << 16) |
    ((byteAt(offset + 2) & 0xff) << 8) |
    (byteAt(offset + 3) & 0xff);

  return String(binary % 10 ** digits).padStart(digits, "0");
}

/**
 * Returns the matched timestep counter, or null. Every window step is
 * compared in constant time with no early exit, so the matching step does
 * not leak through timing.
 */
export function verifyTotpStep(
  secretBase32: string,
  token: string,
  now: number = Date.now(),
  window = 1,
): number | null {
  const clean = token.replace(/\s/g, "");
  if (!/^\d{6,8}$/.test(clean)) return null;

  const stepSeconds = 30;
  const baseStep = Math.floor(now / 1000 / stepSeconds);
  const given = Buffer.from(clean, "utf8");
  let matched: number | null = null;

  for (let offset = -window; offset <= window; offset += 1) {
    const candidate = totpCode(secretBase32, {
      digits: clean.length,
      step: stepSeconds,
      timestamp: (baseStep + offset) * stepSeconds * 1000,
    });
    const candidateBuffer = Buffer.from(candidate, "utf8");
    const equal =
      candidateBuffer.length === given.length && timingSafeEqual(candidateBuffer, given);
    if (equal) matched = baseStep + offset;
  }

  return matched;
}

/** Accepts the current step and one step either side for clock drift. */
export function verifyTotp(
  secretBase32: string,
  token: string,
  options: { digits?: number; step?: number; timestamp?: number; window?: number } = {},
): boolean {
  const clean = token.replace(/\s/g, "");
  if (!/^\d{6,8}$/.test(clean)) return false;

  const step = options.step ?? 30;
  const window = options.window ?? 1;
  const timestamp = options.timestamp ?? Date.now();

  if (step === 30 && (options.digits === undefined || options.digits === clean.length)) {
    return verifyTotpStep(secretBase32, clean, timestamp, window) !== null;
  }

  let matched = false;
  for (let offset = -window; offset <= window; offset += 1) {
    const candidate = totpCode(secretBase32, {
      digits: options.digits ?? clean.length,
      step,
      timestamp: timestamp + offset * step * 1000,
    });
    const equal =
      candidate.length === clean.length &&
      timingSafeEqual(Buffer.from(candidate, "utf8"), Buffer.from(clean, "utf8"));
    matched = matched || equal;
  }
  return matched;
}

export function otpauthUri(input: { secret: string; account: string; issuer: string }): string {
  const label = encodeURIComponent(`${input.issuer}:${input.account}`);
  const params = new URLSearchParams({
    secret: input.secret,
    issuer: input.issuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}
