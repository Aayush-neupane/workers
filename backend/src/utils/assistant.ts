/** Pure rule-based assistant brain — no I/O, fully unit-tested.
 *  Returns a reply + deep links, or null when no rule matches (the caller
 *  then tries the Gemini fallback or a generic fallback). */

export interface AssistLink {
  label: string;
  to: string;
}

export type Persona = "guest" | "customer" | "pro" | "admin";

export interface AssistContext {
  services: { id: string; name: string; slug: string; category: string }[];
  bookings: { booking_no: string; service_name: string; status: string }[];
  signedIn: boolean;
  /** Derived from roles: ADMIN/SUB_ADMIN → admin, WORKER → pro,
   *  CUSTOMER → customer, none → guest. Defaults to signedIn-based. */
  persona?: Persona;
  /** Pro's own jobs (assigned + open requests). */
  jobs?: { booking_no: string; service_name: string; status: string }[];
  /** Pro verification snapshot. */
  verification?: { state: string; active: boolean } | null;
  /** Admin ops snapshot (counts, null when unavailable). */
  ops?: { unassigned: number | null; openTickets: number | null; verifyingPros: number | null };
}

export interface AssistAnswer {
  reply: string;
  links: AssistLink[];
}

const norm = (s: string): string => s.toLowerCase().trim();

function has(text: string, ...words: string[]): boolean {
  return words.some((w) => text.includes(w));
}

const STOPWORDS = new Set([
  "the", "and", "for", "are", "but", "not", "you", "all", "any", "can",
  "had", "her", "was", "one", "our", "out", "has", "have", "with", "this",
  "that", "from", "what", "when", "where", "which", "there", "their", "will",
  "need", "want", "like", "just", "very", "much", "does", "doing", "done",
]);

function keywords(text: string): string[] {
  return text.split(/[^a-z]+/).filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

const STATUS_LABEL: Record<string, string> = {
  pending: "requested",
  "awaiting-worker": "finding your pro",
  confirmed: "confirmed",
  "en-route": "pro en route",
  "in-progress": "in progress",
  "awaiting-confirmation": "waiting for your completion code",
  completed: "completed",
  cancelled: "cancelled",
  disputed: "under dispute review",
};

export function answerRules(message: string, ctx: AssistContext): AssistAnswer | null {
  const t = norm(message);
  if (!t) return null;
  const persona: Persona = ctx.persona ?? (ctx.signedIn ? "customer" : "guest");
  const jobs = ctx.jobs ?? [];

  // --- Greetings (persona-flavoured) ---
  if (/^(namaste|namaskar|hello|hi|hey|good (morning|afternoon|evening)|nepal[\s-]?namaste)\b/.test(t) || t === "hi" || t === "hello") {
    if (persona === "pro") {
      return {
        reply: "Namaste! Aurora Pro at your service — ask about today's jobs, requests, earnings, availability, or verification.",
        links: [{ label: "Open pro portal", to: "/worker" }],
      };
    }
    if (persona === "admin") {
      return {
        reply: "Namaste! Aurora Admin ready — ask about the dispatch queue, tickets, workers awaiting verification, or quotes.",
        links: [{ label: "Open control centre", to: "/admin" }],
      };
    }
    return {
      reply: "Namaste! I'm Aurora, Sajilo's helper. Ask about services, prices, booking, your job status, rewards, or support.",
      links: [
        { label: "Browse services", to: "/services" },
        { label: "Track a booking", to: "/dashboard" },
      ],
    };
  }

  // --- Admin ops intents ---
  if (persona === "admin" && has(t, "dispatch", "queue", "unassigned", "waiting", "pending")) {
    const n = ctx.ops?.unassigned;
    return {
      reply: n === null || n === undefined
        ? "The dispatch queue lives in the control centre — unassigned bookings, aging badges and the live map."
        : n === 0
          ? "Dispatch queue is clear — no unassigned bookings right now."
          : `${n} booking${n === 1 ? " is" : "s are"} waiting for a pro in the dispatch queue.`,
      links: [{ label: "Open dispatch", to: "/admin" }],
    };
  }
  if (persona === "admin" && has(t, "ticket", "support queue", "complaint")) {
    const n = ctx.ops?.openTickets;
    return {
      reply: n === null || n === undefined
        ? "Support tickets live in the control centre — reply there and the customer is notified."
        : n === 0
          ? "No open support tickets. Enjoy the quiet."
          : `${n} support ticket${n === 1 ? " needs" : "s need"} a reply.`,
      links: [{ label: "Open support", to: "/admin" }],
    };
  }
  if (persona === "admin" && has(t, "worker", "pro", "verif", "approv", "staff")) {
    const n = ctx.ops?.verifyingPros;
    return {
      reply: n === null || n === undefined
        ? "Worker verification lives in the control centre — documents, background state and one-click activation."
        : n === 0
          ? "No pros waiting in verification right now."
          : `${n} pro${n === 1 ? " is" : "s are"} waiting in verification.`,
      links: [{ label: "Review pros", to: "/admin" }],
    };
  }

  if (persona === "admin" && has(t, "report", "revenue", "finance", "settlement", "ledger")) {
    return {
      reply: "Revenue, commission ledger, settlements and refunds live under Reports and Finance in the control centre.",
      links: [{ label: "Open reports", to: "/admin" }],
    };
  }

  // --- Pro intents ---
  if (persona === "pro" && has(t, "my job", "today", "shift", "schedule", "upcoming", "assignment")) {
    if (jobs.length === 0) {
      return {
        reply: "No jobs on your plate — check open requests to self-accept eligible ones.",
        links: [{ label: "Open pro portal", to: "/worker" }],
      };
    }
    const first = jobs[0];
    const rest = jobs.length > 1 ? ` Plus ${jobs.length - 1} more.` : "";
    return {
      reply: `Up first: ${first.booking_no} (${first.service_name}) — ${STATUS_LABEL[first.status] ?? first.status}.${rest}`,
      links: [
        { label: `Open ${first.booking_no}`, to: `/track/${first.booking_no}` },
        { label: "All my jobs", to: "/worker" },
      ],
    };
  }
  if (persona === "pro" && has(t, "earning", "pay", "commission", "settlement", "payout", "money", "salary")) {
    return {
      reply: "Per-job earnings with transparent commission, settled weekly by admin to your registered payout method. Update bank/eSewa details via support.",
      links: [{ label: "View earnings", to: "/worker" }],
    };
  }
  if (persona === "pro" && has(t, "request", "open job", "self-accept", "accept")) {
    return {
      reply: "Open requests list eligible unassigned jobs in your skills — self-accept a confirmed one to take it.",
      links: [{ label: "View requests", to: "/worker" }],
    };
  }
  if (persona === "pro" && has(t, "availab", "leave", "day off", "holiday", "sunday off")) {
    return {
      reply: "Set weekly availability in the pro portal — closed days block new assignments automatically.",
      links: [{ label: "Set availability", to: "/worker" }],
    };
  }
  if (persona === "pro" && has(t, "verif", "document", "active", "suspend", "background")) {
    const v = ctx.verification;
    if (v) {
      return {
        reply: v.state === "verified" && v.active
          ? "You're verified and active — eligible for assignments in your skills."
          : v.state === "verified"
            ? "You're verified but paused — contact the office to reactivate."
            : `Verification state: ${v.state} — the office reviews documents in order.`,
        links: [{ label: "Open pro portal", to: "/worker" }],
      };
    }
    return {
      reply: "Verification decides activation — documents, background review, then one-click activation by the office.",
      links: [{ label: "Open pro portal", to: "/worker" }],
    };
  }

  // --- Specific booking number (BK-xxxx): customers + pros ---
  const bkMatch = t.match(/bk[-\s]?(\d{3,6})/i);
  if (bkMatch) {
    const no = `BK-${bkMatch[1]}`;
    const found = ctx.bookings.find((b) => b.booking_no.toUpperCase() === no);
    if (found) {
      return {
        reply: `${found.booking_no} (${found.service_name}) is ${STATUS_LABEL[found.status] ?? found.status}. Open it for the live thread, reschedule and receipt.`,
        links: [{ label: `Open ${found.booking_no}`, to: `/track/${found.booking_no}` }],
      };
    }
    const job = jobs.find((b) => b.booking_no.toUpperCase() === no);
    if (job) {
      return {
        reply: `${job.booking_no} (${job.service_name}) is ${STATUS_LABEL[job.status] ?? job.status}. Open the thread for details and the completion-code flow.`,
        links: [
          { label: `Open ${job.booking_no}`, to: `/track/${job.booking_no}` },
          { label: "All my jobs", to: "/worker" },
        ],
      };
    }
    if (!ctx.signedIn) {
      return {
        reply: `I can't see ${no} without your account — sign in and I'll pull its live status.`,
        links: [{ label: "Sign in", to: "/signin" }],
      };
    }
    return {
      reply: `I don't see ${no} on your account — check the number, or open your jobs list.`,
      links: [{ label: persona === "pro" ? "My jobs" : "My bookings", to: persona === "pro" ? "/worker" : "/dashboard" }],
    };
  }

  // --- Own bookings / tracking ---
  if (has(t, "my booking", "my job", "track", "status", "where is my", "when will", "pro arriv", "assigned")) {
    if (persona === "pro") {
      if (jobs.length === 0) {
        return {
          reply: "No jobs on your plate — check open requests to self-accept eligible ones.",
          links: [{ label: "Open pro portal", to: "/worker" }],
        };
      }
      const latest = jobs[0];
      return {
        reply: `Your latest: ${latest.booking_no} (${latest.service_name}) is ${STATUS_LABEL[latest.status] ?? latest.status}.`,
        links: [
          { label: `Open ${latest.booking_no}`, to: `/track/${latest.booking_no}` },
          { label: "All my jobs", to: "/worker" },
        ],
      };
    }
    if (!ctx.signedIn) {
      return {
        reply: "Sign in and I'll show your live bookings with pro assignment and slot.",
        links: [
          { label: "Sign in", to: "/signin" },
          { label: "Browse services", to: "/services" },
        ],
      };
    }
    if (ctx.bookings.length === 0) {
      return {
        reply: "Nothing on your account yet — book a fixed service or request a quote and I'll track it here.",
        links: [
          { label: "Browse services", to: "/services" },
          { label: "Request a quote", to: "/quotes/new" },
        ],
      };
    }
    const latest = ctx.bookings[0];
    const rest =
      ctx.bookings.length > 1
        ? ` You have ${ctx.bookings.length} bookings total.`
        : "";
    return {
      reply: `Your latest: ${latest.booking_no} (${latest.service_name}) is ${STATUS_LABEL[latest.status] ?? latest.status}.${rest}`,
      links: [
        { label: `Open ${latest.booking_no}`, to: `/track/${latest.booking_no}` },
        { label: "All bookings", to: "/dashboard" },
      ],
    };
  }

  // --- How to book ---
  if (has(t, "how to book", "how do i book", "how book", "book a", "booking process", "steps")) {
    return {
      reply: "Four steps: pick a service, choose your Damak address, pick a slot, confirm. Fixed-price jobs book instantly; uncertain work goes through quotes you compare.",
      links: [
        { label: "Browse services", to: "/services" },
        { label: "Request a quote", to: "/quotes/new" },
      ],
    };
  }

  // --- Quote vs fixed ---
  if (has(t, "quote", "estimate", "inspection")) {
    return {
      reply: "Fixed-price jobs book in four steps. Uncertain work (repaints, furniture repair) goes through quotes: describe it, verified pros propose prices, you accept one to create the booking.",
      links: [{ label: "Request a quote", to: "/quotes/new" }],
    };
  }

  // --- OTP / completion code ---
  if (has(t, "otp", "code", "completion", "verify", "close the job", "finish")) {
    return {
      reply: "When the work ends, a one-time code reaches only you (10 minutes, in-app). Share it with your pro only when the work is actually done — no code, no completion.",
      links: [{ label: "My bookings", to: "/dashboard" }],
    };
  }

  // --- Payments ---
  if (has(t, "payment", "pay", "esewa", "khalti", "cash", "refund")) {
    if (has(t, "refund")) {
      return {
        reply: "Refunds go through support linked to your booking — open a ticket with the booking number and the team processes it.",
        links: [{ label: "Open support ticket", to: "/support" }],
      };
    }
    return {
      reply: "Cash on completion everywhere, plus eSewa and Khalti where configured. Online payments are verified server-side before a job reads paid.",
      links: [{ label: "Browse services", to: "/services" }],
    };
  }

  // --- Cancel / reschedule ---
  if (has(t, "cancel", "reschedule", "change slot", "wrong time", "postpone")) {
    return {
      reply: "Free cancellation before worker confirmation, always. Reschedule from the booking thread — owner, pro or dispatch can propose a new time.",
      links: [{ label: "My bookings", to: "/dashboard" }],
    };
  }

  // --- Coverage / wards ---
  if (has(t, "ward", "coverage", "area", "damak", "location", "where", "jhapa", "itahari", "dharan", "biratnagar")) {
    return {
      reply: "Damak Municipality, wards 1–10 only. Addresses outside the boundary are declined with an explanation — new areas open only by admin announcement.",
      links: [{ label: "Browse services", to: "/services" }],
    };
  }

  // --- Rewards / loyalty / points ---
  if (has(t, "reward", "point", "loyalty", "bonus", "discount", "offer")) {
    return {
      reply: "Every completed job earns loyalty points (100 pts = Rs 50 off at checkout), plus milestone bonuses. Redeem them while booking.",
      links: [
        { label: "My rewards", to: "/rewards" },
        { label: "Browse services", to: "/services" },
      ],
    };
  }

  // --- Referral ---
  if (has(t, "referral", "refer", "invite friend", "promo code")) {
    return {
      reply: "Share your referral code from onboarding or rewards — when your friend's first job completes, you both earn bonus points. Self-referrals are rejected.",
      links: [{ label: "My rewards", to: "/rewards" }],
    };
  }

  // --- Trust / verification ---
  if (has(t, "verif", "trust", "background", "safe", "theft", "stranger")) {
    return {
      reply: "Invite-only pros: admins create every account and review ID, trade certificates and background checks before activation. Only the code sent to you can close a job.",
      links: [{ label: "Ask support", to: "/support" }],
    };
  }

  // --- Become a pro ---
  if (has(t, "become a pro", "join as pro", "work as", "job as", "pro signup", "worker signup", "vacancy")) {
    return {
      reply: "There is no public pro signup — introduce yourself to our team and verification starts from there. Steady Damak jobs, transparent per-job earnings.",
      links: [{ label: "Talk to our team", to: "/support" }],
    };
  }

  // --- Hours / contact / human / support ---
  if (has(t, "hour", "open", "contact", "phone", "number", "human", "call", "office", "address", "sunday", "saturday", "support", "help", "talk to")) {
    return {
      reply: "Damak-5, Himal Chowk · Sun–Sat · 023-580000. Missing-worker and safety reports are prioritized — open a ticket and the team replies there.",
      links: [{ label: "Open support ticket", to: "/support" }],
    };
  }

  // --- Account / sign in ---
  if (has(t, "sign in", "signin", "sign up", "signup", "register", "account", "login", "password")) {
    return {
      reply: "Customers register freely in under a minute. Worker accounts are created by admins and activated by invitation.",
      links: [
        { label: "Sign in", to: "/signin" },
        { label: "Create account", to: "/signup" },
      ],
    };
  }

  // --- Price ---
  if (has(t, "price", "cost", "charge", "rate", "fee", "how much", "paisa", "rs ")) {
    const keys = keywords(t);
    const match = ctx.services
      .filter((s) => {
        const words = `${s.name} ${s.category}`.toLowerCase().split(/[^a-z]+/);
        return keys.some((w) => words.includes(w));
      })
      .slice(0, 3);
    if (match.length > 0) {
      return {
        reply: `Closest matches: ${match.map((s) => s.name).join("; ")}. Open one for the exact price and slot picker.`,
        links: match.map((s) => ({ label: s.name, to: `/services/${s.id}` })),
      };
    }
    return {
      reply: "Every listing is priced by our team — fixed, starting-from, or custom quote. Open the directory for exact prices.",
      links: [{ label: "Browse services", to: "/services" }],
    };
  }

  // --- Service / category match (tap, fan, plumb, clean, paint...) ---
  {
    const keys = keywords(t);
    const match = ctx.services
      .filter((s) => {
        const words = `${s.name} ${s.category}`.toLowerCase().split(/[^a-z]+/);
        return keys.some((w) => words.includes(w));
      })
      .slice(0, 3);
    if (match.length > 0) {
      return {
        reply: `I found: ${match.map((s) => s.name).join("; ")}. Tap one to view, price and book.`,
        links: match.map((s) => ({ label: s.name, to: `/services/${s.id}` })),
      };
    }
  }

  return null;
}
