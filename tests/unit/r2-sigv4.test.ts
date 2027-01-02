import assert from "node:assert/strict";
import test from "node:test";
import { encodeKeyPath, signRequest, signingKey } from "../../src/lib/r2-sigv4.ts";

const SECRET = "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY";

test("SigV4 signing key matches the AWS documented example", () => {
  assert.equal(
    signingKey(SECRET, "20150830", "us-east-1", "iam").toString("hex"),
    "c4afb1cc5771d871763a393e44b703571b55cc28424d1a5e86da6ed3c154a4b9",
  );
});

test("SigV4 request signature matches the AWS get-vanilla test vector", () => {
  const headers = signRequest({
    method: "GET",
    path: "/",
    headers: { Host: "example.amazonaws.com", "X-Amz-Date": "20150830T123600Z" },
    region: "us-east-1",
    service: "service",
    accessKeyId: "AKIDEXAMPLE",
    secretAccessKey: SECRET,
    amzDate: "20150830T123600Z",
  });
  assert.equal(
    headers.authorization,
    "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31",
  );
});

test("object keys are encoded per segment, including the RFC 3986 reserved characters", () => {
  assert.equal(encodeKeyPath("kyc/worker-1/ab cd-id.bin"), "kyc/worker-1/ab%20cd-id.bin");
  assert.equal(encodeKeyPath("a/b(c)!*'"), "a/b%28c%29%21%2A%27");
});
