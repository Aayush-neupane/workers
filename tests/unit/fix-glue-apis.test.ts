import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerRules,
  type AssistantContext,
} from "../../src/features/assistant/rules.ts";

const base: AssistantContext = {
  signedIn: true,
  persona: "customer",
  services: [
    { name: "Tap and mixer repair", slug: "tap-and-mixer-repair", category: "Plumbing" },
  ],
  bookings: [
    {
      id: "b1",
      bookingNo: "SD-2026-0005",
      serviceName: "2BHK deep clean",
      status: "CONFIRMED",
    },
  ],
  jobs: [
    {
      id: "b2",
      bookingNo: "SD-2026-0007",
      serviceName: "Tap and mixer repair",
      status: "EN_ROUTE",
    },
  ],
  points: null,
};

describe("assistant booking-number lookup sign-in gate", () => {
  it("signed-out: booking lookup returns only the sign-in prompt, no booking content", () => {
    const answer = answerRules("Where is SD-2026-0005?", { ...base, signedIn: false });
    assert.ok(answer);
    assert.equal(answer.links.length, 1);
    assert.equal(answer.links[0]?.to, "/signin");
    assert.equal(answer.links[0]?.label, "Sign in");
    assert.doesNotMatch(answer.reply, /deep clean|confirmed/i);
  });

  it("signed-out worker: job lookup by number stays gated too", () => {
    const answer = answerRules("status of SD-2026-0007", {
      ...base,
      signedIn: false,
      persona: "worker",
    });
    assert.ok(answer);
    assert.equal(answer.links[0]?.to, "/signin");
    assert.doesNotMatch(answer.reply, /tap and mixer|on the way/i);
  });

  it("signed-in: booking and job lookups still resolve with content and links", () => {
    const customer = answerRules("Where is SD-2026-0005?", base);
    assert.match(customer?.reply ?? "", /confirmed/);
    assert.equal(customer?.links[0]?.to, "/bookings/b1");

    const worker = answerRules("status of SD-2026-0007", { ...base, persona: "worker" });
    assert.match(worker?.reply ?? "", /on the way/);
    assert.equal(worker?.links[0]?.to, "/bookings/b2");
  });
});
