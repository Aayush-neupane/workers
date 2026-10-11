import { query } from "../db/pool.js";
import { env } from "../config/env.js";
import { answerRules, type AssistContext, type Persona } from "../utils/assistant.js";

/** Persona from session roles: ADMIN/SUB_ADMIN → admin, WORKER → pro,
 *  CUSTOMER → customer, none → guest. */
export function personaFor(roles: string[] | undefined): Persona {
  if (!roles || roles.length === 0) return "guest";
  if (roles.includes("ADMIN") || roles.includes("SUB_ADMIN")) return "admin";
  if (roles.includes("WORKER")) return "pro";
  return "customer";
}

/** Live context for the rules: service catalog + role-scoped data.
 *  Each persona only ever sees its own slice — a pro never receives
 *  another pro's jobs, an admin only gets counts, never row contents. */
export async function buildContext(userId: string | null, roles: string[] | undefined): Promise<AssistContext> {
  const persona = userId ? personaFor(roles) : "guest";
  const s = await query<{ id: string; name: string; slug: string; category: string }>(
    `SELECT s.id, s.name, s.slug, c.slug AS category FROM services s
     JOIN categories c ON c.id = s.category_id ORDER BY s.name`,
  ).catch(() => ({ rows: [] as { id: string; name: string; slug: string; category: string }[] }));
  const ctx: AssistContext = {
    services: s.rows,
    bookings: [],
    signedIn: userId !== null,
    persona,
  };
  if (!userId) return ctx;
  if (persona === "customer" || persona === "guest") {
    const b = await query<{ booking_no: string; service_name: string; status: string }>(
      `SELECT b.booking_no, s.name AS service_name, b.status FROM bookings b
       JOIN services s ON s.id = b.service_id
       WHERE b.customer_id = $1 ORDER BY b.created_at DESC LIMIT 5`,
      [userId],
    ).catch(() => ({ rows: [] as { booking_no: string; service_name: string; status: string }[] }));
    ctx.bookings = b.rows;
  }
  if (persona === "pro") {
    const j = await query<{ booking_no: string; service_name: string; status: string }>(
      `SELECT b.booking_no, s.name AS service_name, b.status FROM bookings b
       JOIN services s ON s.id = b.service_id
       WHERE b.worker_id = $1 AND b.status NOT IN ('completed', 'cancelled')
       ORDER BY b.slot ASC LIMIT 5`,
      [userId],
    ).catch(() => ({ rows: [] as { booking_no: string; service_name: string; status: string }[] }));
    ctx.jobs = j.rows;
    const v = await query<{ verification_state: string; is_active: boolean }>(
      `SELECT verification_state, is_active FROM worker_profiles WHERE user_id = $1`,
      [userId],
    ).catch(() => ({ rows: [] as { verification_state: string; is_active: boolean }[] }));
    ctx.verification = v.rows[0]
      ? { state: v.rows[0].verification_state, active: v.rows[0].is_active }
      : null;
  }
  if (persona === "admin") {
    const [u, t, w] = await Promise.all([
      query<{ n: string }>(`SELECT COUNT(*) AS n FROM bookings WHERE status = 'awaiting-worker'`).catch(() => null),
      query<{ n: string }>(`SELECT COUNT(*) AS n FROM support_tickets WHERE status IN ('open', 'in-progress')`).catch(() => null),
      query<{ n: string }>(`SELECT COUNT(*) AS n FROM worker_profiles WHERE verification_state NOT IN ('verified', 'rejected')`).catch(() => null),
    ]);
    ctx.ops = {
      unassigned: u ? Number(u.rows[0].n) : null,
      openTickets: t ? Number(t.rows[0].n) : null,
      verifyingPros: w ? Number(w.rows[0].n) : null,
    };
  }
  return ctx;
}

const BASE_FACTS = `Damak Municipality, Nepal (wards 1-10); Sun-Sat, Damak-5 Himal Chowk, 023-580000; cash plus eSewa/Khalti where configured; jobs close with a one-time code sent to the customer (10 minutes); free cancellation before worker confirmation; pros are invite-only (no public signup); 100 loyalty pts = Rs 50 off. Never invent prices, phone numbers, wards, or policies. Keep answers under 80 words. Never claim to book, cancel, or change anything — point to the right page instead.`;

const SYSTEMS: Record<Persona, string> = {
  guest: `You are Aurora, Sajilo Damak's support helper. ${BASE_FACTS} The reader is a guest — invite sign-in for anything account-specific. For disputes or safety issues, send people to support. If asked about anything outside Sajilo Damak home services, say so briefly.`,
  customer: `You are Aurora, Sajilo Damak's customer helper. ${BASE_FACTS} The reader is a signed-in customer — help with their bookings, slots, codes, rewards and support. For disputes, send them to support with the booking number. If asked about anything outside Sajilo Damak home services, say so briefly.`,
  pro: `You are Aurora Pro, Sajilo Damak's professional helper. ${BASE_FACTS} The reader is a verified pro — help with their jobs, completion codes, earnings, availability and verification. Never reveal other pros' or customers' private details beyond what's asked about their own jobs. For pay disputes, send them to support.`,
  admin: `You are Aurora Admin, Sajilo Damak's staff helper. ${BASE_FACTS} The reader is staff — help with dispatch, tickets, verification queue and reports navigation. Never reveal customer/pro private details beyond operational need. Point to the control centre.`,
};

interface GeminiPart {
  text?: string;
}

/** Free-tier Gemini fallback. Returns null on any failure (key missing,
 *  quota, network) so the caller can use the static fallback instead. */
export async function geminiReply(message: string, persona: Persona): Promise<string | null> {
  if (!env.GEMINI_API_KEY) return null;
  const ctrl = typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
    ? AbortSignal.timeout(12000)
    : undefined;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: "POST",
        signal: ctrl,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEMS[persona] ?? SYSTEMS.guest }] },
          contents: [{ parts: [{ text: message.slice(0, 500) }] }],
          generationConfig: { maxOutputTokens: 300, temperature: 0.4 },
        }),
      },
    );
    if (!res.ok) return null;
    const j = (await res.json()) as {
      candidates?: { content?: { parts?: GeminiPart[] } }[];
    };
    const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
    if (!text) return null;
    return text.slice(0, 900);
  } catch {
    return null;
  }
}

export { answerRules };
