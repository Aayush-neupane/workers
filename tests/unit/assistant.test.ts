import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  answerRules,
  fallbackAnswer,
  type AssistantContext,
} from "../../src/features/assistant/rules.ts";

const base: AssistantContext = {
  signedIn: true,
  persona: "customer",
  services: [
    { name: "Tap and mixer repair", slug: "tap-and-mixer-repair", category: "Plumbing" },
    { name: "2BHK deep clean", slug: "two-bhk-deep-clean", category: "Cleaning" },
  ],
  bookings: [
    {
      id: "b1",
      bookingNo: "SD-2026-0005",
      serviceName: "2BHK deep clean",
      status: "CONFIRMED",
    },
  ],
  jobs: [],
  points: 120,
};

describe("assistant rules", () => {
  it("greets by persona", () => {
    assert.match(answerRules("Namaste", base)?.reply ?? "", /Namaste/);
    const worker = answerRules("hi", { ...base, persona: "worker" });
    assert.match(worker?.reply ?? "", /jobs|earnings/);
  });

  it("finds a booking by number and links to its page", () => {
    const answer = answerRules("Where is SD-2026-0005?", base);
    assert.match(answer?.reply ?? "", /confirmed/);
    assert.equal(answer?.links[0]?.to, "/bookings/b1");
  });

  it("returns the latest booking for status questions", () => {
    const answer = answerRules("track my booking", base);
    assert.match(answer?.reply ?? "", /SD-2026-0005/);
  });

  it("reports reward balance", () => {
    assert.match(answerRules("how many reward points do I have", base)?.reply ?? "", /120 points/);
  });

  it("asks guests to sign in for tracking", () => {
    const answer = answerRules("where is my booking", {
      ...base,
      signedIn: false,
      bookings: [],
    });
    assert.equal(answer?.links[0]?.to, "/signin");
  });

  it("falls back when nothing matches", () => {
    assert.equal(answerRules("quantum flux capacitor", base), null);
    assert.match(fallbackAnswer().reply, /did not catch/);
  });
});
