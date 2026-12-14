import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AUDIT_ACTIONS } from "../../src/lib/audit.ts";

describe("AUDIT_ACTIONS glue additions", () => {
  it("contains the previously cast/direct actions exactly once", () => {
    const added = [
      "MFA_SETUP_START",
      "MFA_SETUP_CONFIRM",
      "MFA_SETUP_FAIL",
      "WORKER_DOCUMENT_READ",
      "WORKER_PROFILE_UPDATE",
      "WORKER_SUBMIT_REVIEW",
      "WORKER_AVAILABILITY_UPDATE",
      "PAYMENT_INITIATE",
      "PAYMENT_WEBHOOK_MISMATCH",
      "PAYMENT_WEBHOOK_FAILED",
      "PAYMENT_WEBHOOK_CONFLICT",
      "FINANCE_EXPORT",
    ];
    for (const action of added) {
      assert.equal(AUDIT_ACTIONS.filter((a) => a === action).length, 1, action);
    }
    assert.equal(new Set(AUDIT_ACTIONS).size, AUDIT_ACTIONS.length);
  });
});
