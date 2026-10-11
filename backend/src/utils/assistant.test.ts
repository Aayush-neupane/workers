import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { answerRules, type AssistContext } from "./assistant.js";

const ctx: AssistContext = {
  services: [
    { id: "s1", name: "Tap & mixer repair", slug: "tap", category: "plumbing" },
    { id: "s2", name: "Ceiling fan installation", slug: "fan", category: "electrical" },
  ],
  bookings: [{ booking_no: "BK-2001", service_name: "Tap & mixer repair", status: "confirmed" }],
  signedIn: true,
};

const guest: AssistContext = { services: ctx.services, bookings: [], signedIn: false };

describe("assistant rules", () => {
  it("greets", () => {
    const a = answerRules("hello", guest);
    assert.ok(a && a.links.length > 0);
  });

  it("resolves a booking number to its thread", () => {
    const a = answerRules("where is BK-2001?", ctx);
    assert.ok(a?.links[0]?.to === "/track/BK-2001");
  });

  it("asks guests to sign in for booking numbers", () => {
    const a = answerRules("BK-2001 status?", guest);
    assert.ok(a?.links[0]?.to === "/signin");
  });

  it("matches services by keyword", () => {
    const a = answerRules("my tap is leaking, need a plumber", guest);
    assert.ok(a?.links.some((l) => l.to === "/services/s1"));
  });

  it("answers coverage without leaking internals", () => {
    const a = answerRules("do you serve Itahari?", guest);
    assert.ok(a?.reply.includes("wards 1–10"));
  });

  it("returns null for the unknown (Gemini/fallback path)", () => {
    assert.equal(answerRules("blorpt zzz whisker", guest), null);
  });
});

describe("assistant personas", () => {
  const proCtx: AssistContext = {
    services: [],
    bookings: [],
    signedIn: true,
    persona: "pro",
    jobs: [{ booking_no: "BK-2003", service_name: "Ceiling fan installation", status: "in-progress" }],
    verification: { state: "verified", active: true },
  };
  const adminCtx: AssistContext = {
    services: [],
    bookings: [],
    signedIn: true,
    persona: "admin",
    ops: { unassigned: 2, openTickets: 0, verifyingPros: 1 },
  };

  it("pro greeting points at the pro portal", () => {
    const a = answerRules("hello", proCtx);
    assert.ok(a?.links[0]?.to === "/worker");
  });

  it("pro tracking reads their jobs, not customer bookings", () => {
    const a = answerRules("where is my job?", proCtx);
    assert.ok(a?.links[0]?.to === "/track/BK-2003");
  });

  it("pro earnings explain weekly settlement", () => {
    const a = answerRules("when is my payout?", proCtx);
    assert.ok(a?.links[0]?.to === "/worker" && /weekly/i.test(a.reply));
  });

  it("pro resolves their booking numbers", () => {
    const a = answerRules("BK-2003 status?", proCtx);
    assert.ok(a?.links[0]?.to === "/track/BK-2003");
  });

  it("admin dispatch reports the queue count", () => {
    const a = answerRules("dispatch queue?", adminCtx);
    assert.ok(a?.reply.includes("2 booking") && a?.links[0]?.to === "/admin");
  });

  it("admin with clear queues says so", () => {
    const a = answerRules("any tickets?", { ...adminCtx, ops: { unassigned: 0, openTickets: 0, verifyingPros: 0 } });
    assert.ok(/no open/i.test(a?.reply ?? ""));
  });

  it("guests default without a persona field", () => {
    const a = answerRules("hello", { services: [], bookings: [], signedIn: false });
    assert.ok(a?.links.some((l) => l.to === "/services"));
  });
});

describe("assistant shortcut chips (every chip must resolve)", () => {
  const svc = [{ id: "s1", name: "Tap & mixer repair", slug: "tap", category: "plumbing" }];
  const guestCtx: AssistContext = { services: svc, bookings: [], signedIn: false, persona: "guest" };
  const customerCtx: AssistContext = {
    services: svc, bookings: [], signedIn: true, persona: "customer",
  };
  const proCtx: AssistContext = {
    services: svc, bookings: [], signedIn: true, persona: "pro",
    jobs: [{ booking_no: "BK-2003", service_name: "Ceiling fan installation", status: "in-progress" }],
    verification: { state: "verified", active: true },
  };
  const adminCtx: AssistContext = {
    services: svc, bookings: [], signedIn: true, persona: "admin",
    ops: { unassigned: 1, openTickets: 1, verifyingPros: 1 },
  };
  const chips: [string, AssistContext][] = [
    ["Prices", guestCtx],
    ["Coverage", guestCtx],
    ["How to book", guestCtx],
    ["Talk to support", guestCtx],
    ["Track my booking", customerCtx],
    ["Prices", customerCtx],
    ["Coverage", customerCtx],
    ["Talk to support", customerCtx],
    ["My jobs today", proCtx],
    ["Earnings", proCtx],
    ["Open requests", proCtx],
    ["Verification", proCtx],
    ["Dispatch queue", adminCtx],
    ["Open tickets", adminCtx],
    ["Verifying pros", adminCtx],
    ["Reports", adminCtx],
  ];
  for (const [chip, ctx] of chips) {
    it(`chip "${chip}" (${ctx.persona}) answers with a link`, () => {
      const a = answerRules(chip, ctx);
      assert.ok(a, `no answer for chip "${chip}"`);
      assert.ok(a.links.length > 0, `no link for chip "${chip}"`);
    });
  }
});
