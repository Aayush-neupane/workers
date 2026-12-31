import assert from "node:assert/strict";
import {
  createDecipheriv,
  createECDH,
  createHmac,
  createPublicKey,
  randomBytes,
  verify,
} from "node:crypto";
import test from "node:test";
import {
  encryptPushPayload,
  isAllowedPushEndpoint,
  vapidAuthorizationHeader,
} from "../../src/lib/push-crypto.ts";

function hmac(key: Buffer, data: Buffer): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

function decrypt(body: Buffer, auth: Buffer, ua: ReturnType<typeof createECDH>): string {
  const salt = body.subarray(0, 16);
  const idLength = body[20] ?? 0;
  const asPublic = body.subarray(21, 21 + idLength);
  const ciphertext = body.subarray(21 + idLength);
  const shared = ua.computeSecret(asPublic);
  const uaPublic = ua.getPublicKey();

  const prk = hmac(auth, shared);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = hmac(prk, info);
  const prk2 = hmac(salt, ikm);
  const cek = hmac(
    prk2,
    Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])]),
  ).subarray(0, 16);
  const nonce = hmac(
    prk2,
    Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])]),
  ).subarray(0, 12);

  const decipher = createDecipheriv("aes-128-gcm", cek, nonce);
  decipher.setAuthTag(ciphertext.subarray(ciphertext.length - 16));
  const padded = Buffer.concat([
    decipher.update(ciphertext.subarray(0, ciphertext.length - 16)),
    decipher.final(),
  ]);
  assert.equal(padded[padded.length - 1], 2);
  return padded.subarray(0, padded.length - 1).toString("utf8");
}

test("push payload round-trips with the subscription key", () => {
  const ua = createECDH("prime256v1");
  ua.generateKeys();
  const auth = randomBytes(16);
  const payload = JSON.stringify({ title: "Job complete", body: "SD-2026-0001", href: "/alerts" });

  const body = encryptPushPayload(payload, {
    p256dh: ua.getPublicKey().toString("base64url"),
    auth: auth.toString("base64url"),
  });

  assert.equal(decrypt(body, auth, ua), payload);
});

test("only real push services are accepted", () => {
  assert.equal(isAllowedPushEndpoint("https://fcm.googleapis.com/wp/abc"), true);
  assert.equal(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc"), true);
  assert.equal(isAllowedPushEndpoint("https://web.push.apple.com/abc"), true);
  assert.equal(isAllowedPushEndpoint("http://fcm.googleapis.com/wp/abc"), false);
  assert.equal(isAllowedPushEndpoint("https://localhost:3001/internal"), false);
  assert.equal(isAllowedPushEndpoint("https://evil.test/fcm.googleapis.com"), false);
});

test("every push uses a fresh salt and ephemeral key", () => {
  const ua = createECDH("prime256v1");
  ua.generateKeys();
  const auth = randomBytes(16);
  const keys = { p256dh: ua.getPublicKey().toString("base64url"), auth: auth.toString("base64url") };
  const first = encryptPushPayload("hello", keys);
  const second = encryptPushPayload("hello", keys);
  assert.notDeepEqual(first.subarray(0, 16), second.subarray(0, 16));
  assert.notDeepEqual(first.subarray(21, 86), second.subarray(21, 86));
});

test("VAPID authorization signs an ES256 JWT with raw key bytes", () => {
  const ua = createECDH("prime256v1");
  ua.generateKeys();
  const pub = ua.getPublicKey();
  const publicKey = pub.toString("base64url");
  const privateKey = ua.getPrivateKey().toString("base64url");
  const nowSeconds = 1_800_000_000;
  const header = vapidAuthorizationHeader({
    endpoint: "https://fcm.googleapis.com/wp/abc",
    publicKey,
    privateKey,
    subject: "mailto:admin@example.test",
    nowSeconds,
  });

  const match = /^vapid t=([^,]+), k=(.+)$/.exec(header);
  if (!match) throw new Error("missing vapid authorization header");
  assert.equal(match[2], publicKey);
  const parts = (match[1] ?? "").split(".");
  assert.equal(parts.length, 3);
  const h = parts[0] ?? "";
  const p = parts[1] ?? "";
  const s = parts[2] ?? "";
  assert.ok(h && p && s);
  assert.deepEqual(JSON.parse(Buffer.from(h, "base64url").toString()), { typ: "JWT", alg: "ES256" });
  assert.deepEqual(JSON.parse(Buffer.from(p, "base64url").toString()), {
    aud: "https://fcm.googleapis.com",
    exp: nowSeconds + 12 * 60 * 60,
    sub: "mailto:admin@example.test",
  });
  const key = createPublicKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x: pub.subarray(1, 33).toString("base64url"),
      y: pub.subarray(33, 65).toString("base64url"),
    },
    format: "jwk",
  });
  assert.equal(
    verify("sha256", Buffer.from(`${h}.${p}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url")),
    true,
  );
});

test("VAPID rejects a key pair that does not match", () => {
  const first = createECDH("prime256v1");
  first.generateKeys();
  const second = createECDH("prime256v1");
  second.generateKeys();
  assert.throws(() =>
    vapidAuthorizationHeader({
      endpoint: "https://fcm.googleapis.com/wp/abc",
      publicKey: first.getPublicKey().toString("base64url"),
      privateKey: second.getPrivateKey().toString("base64url"),
      subject: "mailto:admin@example.test",
    }),
  );
});
