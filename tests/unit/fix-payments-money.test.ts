import assert from "node:assert/strict";
import test from "node:test";
import { formatNpr, parseRupeesToPaisa, paisaToRupees } from "../../src/lib/money.ts";
import { refundCommissionPaisa } from "../../src/features/payments/refund.ts";
import {
  checkManualAdjustmentBounds,
  signedEffectiveCommissionPaisa,
} from "../../src/features/admin/settlement.ts";
import { canonicalCheckoutParams, signCheckoutParams } from "../../src/features/payments/webhook.ts";

test("negative paisa formats with a single leading minus", () => {
  assert.equal(paisaToRupees(-250), "-2.50");
  assert.equal(paisaToRupees(-200), "-2");
  assert.equal(paisaToRupees(-5), "-0.05");
  assert.equal(formatNpr(-250), "−Rs 2.50");
  assert.equal(formatNpr(-120050), "−Rs 1,200.50");
});

test("money formatters refuse unsafe integers", () => {
  assert.throws(() => formatNpr(2 ** 53), /integer paisa/);
  assert.throws(() => paisaToRupees(2 ** 53), /integer paisa/);
  assert.throws(() => paisaToRupees(Number.MAX_SAFE_INTEGER + 1), /integer paisa/);
});

test("rupee input accepts a leading minus for adjustments only", () => {
  assert.equal(parseRupeesToPaisa("-5"), -500);
  assert.equal(parseRupeesToPaisa("-1,200.50"), -120050);
  assert.equal(parseRupeesToPaisa("-0.05"), -5);
  assert.equal(paisaToRupees(parseRupeesToPaisa("-12.05")), "-12.05");
  for (const input of ["-", "--5", "5-", "-1.234", "- 5"]) {
    assert.throws(() => parseRupeesToPaisa(input), /Enter an amount/);
  }
});

test("cumulative refund rounding zeroes commission exactly (3 x 3 paisa at 15%)", () => {
  // Total payment 9 paisa, commission 15% -> round(9 * 0.15) = 1 paisa.
  let alreadyRefunded = 0;
  let alreadyClawed = 0;
  const slices: number[] = [];
  for (let i = 0; i < 3; i += 1) {
    const slice = refundCommissionPaisa({
      refundPaisa: 3,
      commissionBps: 1500,
      remainingCommissionPaisa: 1 - alreadyClawed,
      alreadyRefundedPaisa: alreadyRefunded,
      alreadyClawedPaisa: alreadyClawed,
      totalRefundablePaisa: 9,
    });
    slices.push(slice);
    alreadyRefunded += 3;
    alreadyClawed += slice;
  }
  assert.deepEqual(slices, [0, 1, 0]);
  assert.equal(alreadyClawed, 1);
});

test("manual adjustment bounds block clawback past the original commission", () => {
  const ok = checkManualAdjustmentBounds({
    amountPaisa: -500,
    commissionPaisa: 1500,
    grossPaisa: 10_000,
    existingAdjustmentPaisa: -200,
  });
  assert.deepEqual(ok, { effectiveBeforePaisa: 1300, effectiveAfterPaisa: 800 });

  assert.throws(
    () =>
      checkManualAdjustmentBounds({
        amountPaisa: -1400,
        commissionPaisa: 1500,
        grossPaisa: 10_000,
        existingAdjustmentPaisa: -200,
      }),
    /claw back more than the original commission/,
  );
  assert.throws(
    () =>
      checkManualAdjustmentBounds({
        amountPaisa: 10_001,
        commissionPaisa: 1500,
        grossPaisa: 10_000,
        existingAdjustmentPaisa: 0,
      }),
    /job gross/,
  );
  assert.throws(
    () =>
      checkManualAdjustmentBounds({
        amountPaisa: 9000,
        commissionPaisa: 1500,
        grossPaisa: 10_000,
        existingAdjustmentPaisa: 2000,
      }),
    /exceed the job gross/,
  );
});

test("signed effective commission can go negative for reporting", () => {
  assert.equal(signedEffectiveCommissionPaisa(1500, -2000), -500);
  assert.equal(signedEffectiveCommissionPaisa(1500, -200), 1300);
});

test("checkout params sign over canonical sorted pairs", () => {
  const params = { reference: "sd_1", method: "ESEWA", booking: "DMK-1", amountPaisa: "5000" };
  assert.equal(
    canonicalCheckoutParams(params),
    "amountPaisa=5000&booking=DMK-1&method=ESEWA&reference=sd_1",
  );
  const signature = signCheckoutParams(params, "secret");
  assert.equal(signCheckoutParams({ ...params }, "secret"), signature);
  assert.notEqual(signCheckoutParams({ ...params, amountPaisa: "1" }, "secret"), signature);
});
