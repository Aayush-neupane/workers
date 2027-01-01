/**
 * Rules-based help desk. Pure: no I/O, no model. Returns null when nothing
 * matches so the caller can offer the human support path.
 */
export type AssistantLink = { label: string; to: string };

export type AssistantPersona = "customer" | "worker" | "admin";

export type AssistantContext = {
  signedIn: boolean;
  persona: AssistantPersona;
  services: { name: string; slug: string; category: string }[];
  bookings: { id: string; bookingNo: string; serviceName: string; status: string }[];
  jobs: { id: string; bookingNo: string; serviceName: string; status: string }[];
  points: number | null;
  /** Settings-driven values; defaults keep older callers/tests honest. */
  commissionPct?: number;
  pointsPerNpr100?: number;
  redeemPoints?: number;
  redeemDiscountRupees?: number;
};

export type AssistantAnswer = { reply: string; links: AssistantLink[] };

const STATUS: Record<string, string> = {
  AWAITING_WORKER: "finding your pro",
  CONFIRMED: "confirmed",
  EN_ROUTE: "pro on the way",
  IN_PROGRESS: "in progress",
  AWAITING_CONFIRMATION: "waiting for your completion code",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  DISPUTED: "under review",
  NO_SHOW: "no show",
  EXPIRED: "expired",
};

const norm = (value: string): string => value.toLowerCase().trim();
const has = (text: string, ...words: string[]): boolean => words.some((word) => text.includes(word));

export function answerRules(message: string, context: AssistantContext): AssistantAnswer | null {
  const text = norm(message);
  if (!text) return null;

  if (/^(namaste|namaskar|hello|hi|hey)\b/.test(text)) {
    return {
      reply:
        context.persona === "worker"
          ? "Namaste! Ask me about today's jobs, earnings, availability or verification."
          : context.persona === "admin"
            ? "Namaste! Ask me about bookings, dispatch, support tickets or quotes."
            : "Namaste! Ask me about services, prices, a booking, rewards or support.",
      links:
        context.persona === "worker"
          ? [{ label: "Open my jobs", to: "/worker/jobs" }]
          : context.persona === "admin"
            ? [{ label: "Open console", to: "/admin" }]
            : [
                { label: "Browse services", to: "/services" },
                { label: "Help and support", to: "/help" },
              ],
    };
  }

  const bookingMatch = text.match(/sd-?(\d{4})-?(\d{3,6})/);
  if (bookingMatch) {
    const year = bookingMatch[1] ?? "";
    const serial = bookingMatch[2] ?? "";
    const wanted = `SD-${year}-${serial.padStart(4, "0")}`;
    // Signed-out visitors never see booking content, even if rows are in
    // context (mirrors the tracking branch gate below).
    const found = context.signedIn
      ? (context.bookings.find((booking) => booking.bookingNo === wanted) ??
        context.jobs.find((job) => job.bookingNo === wanted))
      : undefined;
    if (found) {
      return {
        reply: `${found.bookingNo} (${found.serviceName}) is ${STATUS[found.status] ?? found.status.toLowerCase()}.`,
        links: [{ label: `Open ${found.bookingNo}`, to: `/bookings/${found.id}` }],
      };
    }
    return {
      reply: context.signedIn
        ? `I cannot see ${wanted} on this account. Check the number or open your bookings.`
        : `Sign in and I can look up ${wanted}.`,
      links: [{ label: context.signedIn ? "My bookings" : "Sign in", to: context.signedIn ? "/bookings" : "/signin" }],
    };
  }

  if (has(text, "my booking", "track", "status", "where is", "pro arriv", "assigned", "when will")) {
    if (context.persona === "worker") {
      if (context.jobs.length === 0) {
        return {
          reply: "No jobs on your plate right now. Open requests appear on your jobs page.",
          links: [{ label: "My jobs", to: "/worker/jobs" }],
        };
      }
      const job = context.jobs[0];
      if (!job) {
        return {
          reply: "No jobs on your plate right now. Open requests appear on your jobs page.",
          links: [{ label: "My jobs", to: "/worker/jobs" }],
        };
      }
      return {
        reply: `Latest job: ${job.bookingNo} (${job.serviceName}) is ${STATUS[job.status] ?? job.status.toLowerCase()}.`,
        links: [{ label: "My jobs", to: "/worker/jobs" }],
      };
    }
    if (!context.signedIn) {
      return {
        reply: "Sign in and I can show your live booking status and pro.",
        links: [{ label: "Sign in", to: "/signin" }],
      };
    }
    if (context.bookings.length === 0) {
      return {
        reply: "No bookings yet. Pick a fixed-price service or request a quote.",
        links: [
          { label: "Browse services", to: "/services" },
          { label: "Request a quote", to: "/services" },
        ],
      };
    }
    const booking = context.bookings[0];
    if (!booking) {
      return {
        reply: "No bookings yet. Pick a fixed-price service or request a quote.",
        links: [
          { label: "Browse services", to: "/services" },
          { label: "Request a quote", to: "/services" },
        ],
      };
    }
    return {
      reply: `Latest: ${booking.bookingNo} (${booking.serviceName}) is ${STATUS[booking.status] ?? booking.status.toLowerCase()}.`,
      links: [{ label: "My bookings", to: "/bookings" }],
    };
  }

  if (has(text, "cancel")) {
    return {
      reply:
        "Free to cancel until a pro is assigned. After that, open the booking and cancel or contact support; the office helps with the rest.",
      links: [
        { label: "My bookings", to: "/bookings" },
        { label: "Support", to: "/support" },
      ],
    };
  }

  if (has(text, "reschedul", "change time", "move my", "different day", "different time")) {
    return {
      reply:
        "Open the booking and tap Reschedule. The office approves the new slot, then you and the pro both see it.",
      links: [{ label: "My bookings", to: "/bookings" }],
    };
  }

  if (has(text, "payment", "pay", "cash", "esewa", "khalti", "refund", "receipt")) {
    return {
      reply:
        "Cash is standard: pay the pro after the work, then share the 6-digit completion code. Online payment is available on some bookings. Refunds go back to the original method through the office.",
      links: [{ label: "My bookings", to: "/bookings" }],
    };
  }

  if (has(text, "reward", "point", "referral", "invite")) {
    const balance = context.points === null ? "" : ` You have ${context.points} points.`;
    const per = context.pointsPerNpr100 ?? 1;
    const redeemPoints = context.redeemPoints ?? 100;
    const redeemRupees = context.redeemDiscountRupees ?? 50;
    return {
      reply: `Earn ${per} point${per === 1 ? "" : "s"} per Rs 100 on completed jobs. ${redeemPoints} points = Rs ${redeemRupees} off.${balance}`,
      links: [{ label: "Rewards", to: "/account" }],
    };
  }

  if (has(text, "quote", "estimate", "inspection")) {
    return {
      reply:
        "For inspection or custom work, send a quote request with your preferred time. The office prices the job and names the pro; you approve the quote before anything is booked.",
      links: [{ label: "Services", to: "/services" }],
    };
  }

  if (has(text, "price", "cost", "how much", "rate")) {
    const matches = context.services.filter((service) => text.includes(service.name.toLowerCase()));
    const service = matches[0];
    if (service) {
      return {
        reply: `${service.name} is listed under ${service.category}. Open it for the exact price and slots.`,
        links: [{ label: service.name, to: `/services/${service.slug}` }],
      };
    }
    return {
      reply: "Fixed services show their price up front. Inspection and custom work get a quote first.",
      links: [{ label: "Browse services", to: "/services" }],
    };
  }

  if (has(text, "book", "how do i", "sign up", "sign in", "otp", "account")) {
    return {
      reply:
        "Sign in with your phone and the OTP. Pick a service and slot, confirm the address, and we look for a pro.",
      links: [
        { label: "Browse services", to: "/services" },
        { label: "Sign in", to: "/signin" },
      ],
    };
  }

  if (context.persona === "worker" && has(text, "earn", "payout", "commission", "settlement", "money")) {
    const pct = context.commissionPct ?? 15;
    return {
      reply: `Each completed job shows gross, ${pct}% commission and your net. Payouts are settled weekly.`,
      links: [{ label: "Earnings", to: "/worker/earnings" }],
    };
  }

  if (context.persona === "worker" && has(text, "availab", "leave", "day off", "holiday")) {
    return {
      reply: "Set your weekly days and hours in availability. The office does not assign jobs on closed days.",
      links: [{ label: "Availability", to: "/worker/availability" }],
    };
  }

  if (has(text, "support", "help", "human", "call", "contact", "complain", "problem")) {
    return {
      reply: "Open a support ticket and the office replies during working hours. For an urgent job issue, call 9800000000.",
      links: [{ label: "Support", to: "/support" }],
    };
  }

  return null;
}

export function fallbackAnswer(): AssistantAnswer {
  return {
    reply: "I did not catch that. Try asking about prices, a booking, rewards or support — or open a ticket.",
    links: [{ label: "Support", to: "/support" }],
  };
}
