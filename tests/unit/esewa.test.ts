import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import {
  ESEWA_SIGNED_FIELDS,
  esewaFormFields,
  esewaMessage,
  esewaPaisa,
  esewaRupees,
  esewaSign,
  esewaStatusUrl,
  parseEsewaReturn,
} from "../../src/features/payments/esewa.ts";

const SECRET = "test-esewa-secret";

function redirectData(fields: Record<string, string>, names: string): string {
  const signature = esewaSign(esewaMessage(fields, names), SECRET);
  return Buffer.from(JSON.stringify({ ...fields, signature })).toString("base64");
}

test("eSewa form signs total_amount, transaction_uuid and product_code in that order", () => {
  const fields = esewaFormFields({
    amountPaisa: 150050,
    transactionUuid: "sd-11-201-13",
    productCode: "EPAYTEST",
    successUrl: "https://example.test/ok",
    failureUrl: "https://example.test/fail",
    secret: SECRET,
  });
  assert.equal(fields.total_amount, "1500.50");
  assert.equal(fields.signed_field_names, ESEWA_SIGNED_FIELDS);
  const expected = createHmac("sha256", SECRET)
    .update("total_amount=1500.50,transaction_uuid=sd-11-201-13,product_code=EPAYTEST")
    .digest("base64");
  assert.equal(fields.signature, expected);
});

test("eSewa amounts convert both ways without float drift", () => {
  assert.equal(esewaRupees(100000), "1000");
  assert.equal(esewaRupees(100050), "1000.50");
  assert.equal(esewaPaisa("1,000.0"), 100000);
  assert.equal(esewaPaisa("1500.50"), 150050);
  assert.throws(() => esewaPaisa("12.345"));
  assert.throws(() => esewaRupees(0));
});

test("eSewa form rejects references eSewa would refuse", () => {
  assert.throws(() =>
    esewaFormFields({
      amountPaisa: 1000,
      transactionUuid: "sd_underscore",
      productCode: "EPAYTEST",
      successUrl: "https://example.test/ok",
      failureUrl: "https://example.test/fail",
      secret: SECRET,
    }),
  );
});

test("a correctly signed eSewa return is accepted", () => {
  const names = "transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names";
  const fields = {
    transaction_code: "0LD5CEH",
    status: "COMPLETE",
    total_amount: "1,000.0",
    transaction_uuid: "sd-1",
    product_code: "EPAYTEST",
    signed_field_names: names,
  };
  const result = parseEsewaReturn(redirectData(fields, names), SECRET);
  assert.equal(result.status, "COMPLETE");
  assert.equal(result.transactionUuid, "sd-1");
  assert.equal(esewaPaisa(result.totalAmount), 100000);
});

test("a tampered eSewa return, a wrong secret or an unsigned status is rejected", () => {
  const names = "transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names";
  const fields = {
    transaction_code: "0LD5CEH",
    status: "COMPLETE",
    total_amount: "1000",
    transaction_uuid: "sd-1",
    product_code: "EPAYTEST",
    signed_field_names: names,
  };
  const data = redirectData(fields, names);
  const tampered = Buffer.from(
    JSON.stringify({ ...JSON.parse(Buffer.from(data, "base64").toString()), total_amount: "1" }),
  ).toString("base64");
  assert.throws(() => parseEsewaReturn(tampered, SECRET));
  assert.throws(() => parseEsewaReturn(data, "another-secret"));
  const unsigned = redirectData(fields, "transaction_code,total_amount,transaction_uuid,product_code,signed_field_names");
  assert.throws(() => parseEsewaReturn(unsigned, SECRET));
});

test("eSewa status URL carries the rupee amount the form was signed with", () => {
  const url = new URL(
    esewaStatusUrl("https://rc.esewa.com.np/api/epay/transaction/status/", {
      productCode: "EPAYTEST",
      amountPaisa: 150050,
      transactionUuid: "sd-1",
    }),
  );
  assert.equal(url.searchParams.get("total_amount"), "1500.50");
  assert.equal(url.searchParams.get("transaction_uuid"), "sd-1");
});
