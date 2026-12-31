import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign } from "node:crypto";

const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
];

/** Payload did not fit the single aes128gcm record this writer emits. */
export class PushPayloadTooLargeError extends Error {
  constructor() {
    super("Push payload exceeds one encrypted record (4096 bytes).");
    this.name = "PushPayloadTooLargeError";
  }
}

/** Only real push services; otherwise a saved endpoint is an SSRF target. */
export function isAllowedPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:") return false;
    if (url.port !== "" && url.port !== "443") return false;
    const host = url.hostname.toLowerCase();
    return (
      PUSH_HOSTS.includes(host) ||
      host.endsWith(".push.services.mozilla.com") ||
      host.endsWith(".notify.windows.com")
    );
  } catch {
    return false;
  }
}

function hmac(key: Buffer, data: Buffer): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

/**
 * RFC 8291 aes128gcm encryption. Written in-house so the build keeps its
 * dependency budget; the decrypt test covers the wire format.
 */
export function encryptPushPayload(
  payload: string,
  subscription: { p256dh: string; auth: string },
): Buffer {
  // One record holds 4096 bytes on the wire: payload + 1 padding byte + the
  // 16-byte GCM tag must fit, or the single-record format breaks.
  if (Buffer.byteLength(payload, "utf8") + 1 + 16 > 4096) {
    throw new PushPayloadTooLargeError();
  }
  const uaPublic = Buffer.from(subscription.p256dh, "base64url");
  const authSecret = Buffer.from(subscription.auth, "base64url");

  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const sharedSecret = ecdh.computeSecret(uaPublic);
  const salt = randomBytes(16);

  const prk = hmac(authSecret, sharedSecret);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = hmac(prk, keyInfo);
  const prk2 = hmac(salt, ikm);
  const cek = hmac(
    prk2,
    Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])]),
  ).subarray(0, 16);
  const nonce = hmac(
    prk2,
    Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])]),
  ).subarray(0, 12);

  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const padded = Buffer.concat([Buffer.from(payload, "utf8"), Buffer.from([2])]);
  const ciphertext = Buffer.concat([cipher.update(padded), cipher.final(), cipher.getAuthTag()]);

  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096, 0);
  const idLength = Buffer.from([asPublic.length]);

  return Buffer.concat([salt, recordSize, idLength, asPublic, ciphertext]);
}

/** PKCS#8 wrapper for a raw P-256 private key (RFC 5915 inside RFC 5208). */
const PKCS8_P256_PREFIX = Buffer.from(
  "308187020100301306072a8648ce3d020106082a8648ce3d030107046d306b0201010420",
  "hex",
);
const PKCS8_P256_PUBLIC_MARKER = Buffer.from("a144034200", "hex");

/**
 * RFC 8292 VAPID authorization header. Keys are the standard raw base64url
 * forms: 65-byte uncompressed public point and 32-byte private scalar.
 */
export function vapidAuthorizationHeader(input: {
  endpoint: string;
  publicKey: string;
  privateKey: string;
  subject: string;
  nowSeconds?: number;
}): string {
  const priv = Buffer.from(input.privateKey, "base64url");
  const pub = Buffer.from(input.publicKey, "base64url");
  if (priv.length !== 32) throw new Error("VAPID_PRIVATE_KEY must decode to 32 bytes");
  if (pub.length !== 65 || pub[0] !== 4) {
    throw new Error("VAPID_PUBLIC_KEY must be a 65-byte uncompressed EC point");
  }

  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(priv);
  if (!ecdh.getPublicKey().equals(pub)) {
    throw new Error("VAPID public key does not match the private key");
  }

  const der = Buffer.concat([
    PKCS8_P256_PREFIX,
    priv,
    PKCS8_P256_PUBLIC_MARKER,
    pub,
  ]);
  const key = createPrivateKey({ key: der, format: "der", type: "pkcs8" });
  const header = Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      aud: new URL(input.endpoint).origin,
      exp: Math.floor(input.nowSeconds ?? Date.now() / 1000) + 12 * 60 * 60,
      sub: input.subject,
    }),
  ).toString("base64url");
  const signature = sign("sha256", Buffer.from(`${header}.${payload}`), {
    key,
    dsaEncoding: "ieee-p1363",
  });
  return `vapid t=${header}.${payload}.${signature.toString("base64url")}, k=${input.publicKey}`;
}
