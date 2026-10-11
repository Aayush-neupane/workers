import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { validate } from "../middleware/validate.js";
import { ah } from "../middleware/async.js";
import { optionalAuth } from "../middleware/auth.js";
import { env } from "../config/env.js";
import { buildContext, geminiReply, answerRules, personaFor } from "../services/assistant.js";

const router = Router();

// Per-minute flood guard (the daily caps below are the real budget control).
const minuteLimiter = rateLimit({ windowMs: 60_000, max: 20 });

// Daily spend caps: in-memory per-user + global counters, reset each day.
// Single-instance MVP: a restart resets counters (fail-open for users, the
// minute limiter still holds). Managed multi-instance deploys should move
// these to Redis/DB.
let globalDay = "";
let globalCount = 0;
const userCounts = new Map<string, { day: string; count: number }>();

function overCap(key: string): boolean {
  const today = new Date().toISOString().slice(0, 10);
  if (globalDay !== today) {
    globalDay = today;
    globalCount = 0;
  }
  if (globalCount >= env.ASSISTANT_DAILY_GLOBAL_CAP) return true;
  const cur = userCounts.get(key);
  if (!cur || cur.day !== today) {
    userCounts.set(key, { day: today, count: 0 });
    return false;
  }
  return cur.count >= env.ASSISTANT_DAILY_USER_CAP;
}

function countUse(key: string): void {
  globalCount += 1;
  const cur = userCounts.get(key);
  if (cur) cur.count += 1;
}

const FALLBACK = {
  reply: "I didn't quite get that — try asking about services, prices, booking steps, your job status, rewards, or support. A human replies to tickets here.",
  links: [
    { label: "Browse services", to: "/services" },
    { label: "Ask support", to: "/support" },
  ],
};

/** Free-first chat: rules answer from your own catalog, Gemini (free tier)
 *  only fills the gaps. Read-only — it never books, cancels or changes. */
router.post(
  "/assistant/chat",
  minuteLimiter,
  optionalAuth,
  validate(z.object({ message: z.string().trim().min(1).max(500) })),
  ah(async (req, res) => {
    const f = req.body as { message: string };
    const key = req.user ? `u:${req.user.id}` : `ip:${req.ip ?? "unknown"}`;
    if (overCap(key)) {
      return res.status(429).json({
        error: "Chat limit reached for today — try again tomorrow, or ask support directly.",
        links: [{ label: "Ask support", to: "/support" }],
        provider: "rules",
        persona: req.user ? personaFor(req.user.roles) : "guest",
      });
    }
    countUse(key);
    const ctx = await buildContext(req.user?.id ?? null, req.user?.roles);
    const ruled = answerRules(f.message, ctx);
    if (ruled) return res.json({ ...ruled, provider: "rules", persona: ctx.persona });
    const ai = await geminiReply(f.message, ctx.persona ?? "guest");
    if (ai) {
      return res.json({
        reply: ai,
        links: [{ label: "Browse services", to: "/services" }],
        provider: "gemini",
        persona: ctx.persona,
      });
    }
    return res.json({ ...FALLBACK, provider: "rules", persona: ctx.persona });
  }),
);

export default router;
