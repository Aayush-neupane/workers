import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, Send, X } from "lucide-react";
import { Button } from "./ui";
import { post } from "../lib/api";
import { useAuth } from "../lib/auth";

interface ChatLink {
  label: string;
  to: string;
}

interface Msg {
  from: "user" | "bot";
  text: string;
  links?: ChatLink[];
}

type Persona = "guest" | "customer" | "pro" | "admin";

const GREETINGS: Record<Persona, Msg> = {
  guest: {
    from: "bot",
    text: "Namaste! I'm Aurora, Sajilo's intelligence. Ask about services, prices, booking, rewards, or support.",
    links: [
      { label: "Browse services", to: "/services" },
      { label: "Sign in to track", to: "/signin" },
    ],
  },
  customer: {
    from: "bot",
    text: "Namaste! I'm Aurora, tuned for you — ask about services, your bookings, codes, rewards, or support.",
    links: [
      { label: "Browse services", to: "/services" },
      { label: "Track a booking", to: "/dashboard" },
    ],
  },
  pro: {
    from: "bot",
    text: "Namaste! Aurora Pro at your service — ask about today's jobs, requests, earnings, availability, or verification.",
    links: [{ label: "Open pro portal", to: "/worker" }],
  },
  admin: {
    from: "bot",
    text: "Namaste! Aurora Admin ready — ask about the dispatch queue, tickets, workers awaiting verification, or quotes.",
    links: [{ label: "Open control centre", to: "/admin" }],
  },
};

const QUICK: Record<Persona, string[]> = {
  guest: ["Prices", "Coverage", "How to book", "Talk to support"],
  customer: ["Track my booking", "Prices", "Coverage", "Talk to support"],
  pro: ["My jobs today", "Earnings", "Open requests", "Verification"],
  admin: ["Dispatch queue", "Open tickets", "Verifying pros", "Reports"],
};

const SUBTITLE: Record<Persona, string> = {
  guest: "Ask me anything",
  customer: "Your helper",
  pro: "Pro edition",
  admin: "Admin edition",
};

/** Aurora Intelligence — free-first helper with a per-role edition.
 *  Guests/customers get booking help, pros get jobs/earnings help,
 *  admins get ops help. Read-only — it never books or changes. */
export function AssistantWidget() {
  const { user, role, ready } = useAuth();
  const persona: Persona = role === "worker" ? "pro" : role === "admin" ? "admin" : role === "customer" ? "customer" : "guest";
  const uid = user?.id ?? null;
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([GREETINGS.guest]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [limited, setLimited] = useState(false);
  const [logoOk, setLogoOk] = useState(true);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<string | null>(null);

  // Chats are never stored — memory only, and scoped to one account.
  // Any account change (login, logout, switch) wipes the conversation
  // and starts the new edition's greeting, so a client's chat can never
  // appear inside a pro's (or anyone else's) session.
  useEffect(() => {
    if (!ready) return;
    const session = `${uid ?? "guest"}:${persona}`;
    if (sessionRef.current === session) return;
    sessionRef.current = session;
    setMsgs([GREETINGS[persona]]);
    setInput("");
    setBusy(false);
    setLimited(false);
  }, [ready, uid, persona]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
  }, [msgs, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open ]);

  async function send(text: string) {
    const clean = text.trim().slice(0, 500);
    if (!clean || busy) return;
    setInput("");
    setMsgs((m) => [...m, { from: "user", text: clean }]);
    setBusy(true);
    try {
      const d = await post<{ reply: string; links?: ChatLink[] }>("/api/assistant/chat", { message: clean });
      setMsgs((m) => [...m, { from: "bot", text: d.reply, links: d.links }]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (/limit reached/i.test(msg)) {
        setLimited(true);
        setMsgs((m) => [...m, {
          from: "bot",
          text: "Chat limit reached for today — try again tomorrow, or ask support directly.",
          links: [{ label: "Ask support", to: "/support" }],
        }]);
      } else {
        setMsgs((m) => [...m, {
          from: "bot",
          text: "Connection hiccup — check your internet and try again.",
          links: [{ label: "Ask support", to: "/support" }],
        }]);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!open && (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Aurora Intelligence chat"
          aria-expanded={open}
          className="elev-2 fixed right-4 bottom-20 z-40 grid size-12 place-items-center overflow-hidden rounded-full bg-pine-950 transition hover:bg-pine-800 active:scale-95 md:right-6 md:bottom-6"
          style={{ marginBottom: "env(safe-area-inset-bottom)" }}
        >
          {logoOk ? (
            <img src="/ailogo.svg" alt="" aria-hidden="true" width={30} height={30} draggable={false} onError={() => setLogoOk(false)} />
          ) : (
            <MessageCircle size={22} aria-hidden="true" className="text-marigold-300" />
          )}
        </button>
      )}
      {open && (
        <div role="dialog" aria-modal="false" aria-label="Aurora Intelligence chat"
          className="elev-2 fixed inset-x-3 bottom-20 z-50 flex max-h-[70vh] flex-col overflow-hidden rounded-lg border border-outline bg-white md:inset-x-auto md:right-6 md:bottom-6 md:w-96"
          style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
          <div className="flex items-center justify-between gap-2 border-b border-outline/60 bg-pine-950 px-4 py-2.5 text-white">
            <span className="flex min-w-0 items-center gap-2">
              {logoOk ? (
                <img src="/ailogo.svg" alt="Aurora Intelligence" width={26} height={26} draggable={false} onError={() => setLogoOk(false)} className="shrink-0" />
              ) : (
                <MessageCircle size={20} aria-hidden="true" className="shrink-0 text-marigold-300" />
              )}
              <span className="leading-tight">
                <span className="block text-sm font-extrabold">Aurora Intelligence</span>
                <span className="block text-[11px] font-semibold text-white/70">{SUBTITLE[persona]}</span>
              </span>
            </span>
            <button type="button" onClick={() => { setOpen(false); buttonRef.current?.focus(); }} aria-label="Close chat" className="rounded-md p-1.5 hover:bg-white/10">
              <X size={18} />
            </button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {msgs.map((m, i) => (
              <div key={i} className={`flex ${m.from === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                  m.from === "user" ? "bg-pine-950 text-white" : "bg-surface-container"
                }`}>
                  <p>{m.text}</p>
                  {m.links && m.links.length > 0 && (
                    <span className="mt-2 flex flex-wrap gap-1.5">
                      {m.links.map((l) => (
                        <Link key={l.to + l.label} to={l.to} onClick={() => setOpen(false)}
                          className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-bold transition active:scale-95 ${
                            m.from === "user"
                              ? "bg-white/15 text-white hover:bg-white/25"
                              : "bg-pine-950 text-white hover:bg-pine-800"
                          }`}>
                          {l.label}
                        </Link>
                      ))}
                    </span>
                  )}
                </div>
              </div>
            ))}
            {busy && <p role="status" className="text-xs text-on-surface-variant">Thinking…</p>}
            <div ref={endRef} />
          </div>
          {!limited && (
            <div className="flex flex-wrap gap-1.5 border-t border-outline/60 px-3 pt-2.5">
              {QUICK[persona].map((q) => (
                <button key={q} type="button" onClick={() => void send(q)} disabled={busy}
                  className="rounded-full border border-outline px-2.5 py-1 text-xs font-bold transition hover:border-pine-800 disabled:opacity-50">
                  {q}
                </button>
              ))}
            </div>
          )}
          <form
            className="flex gap-1.5 p-3"
            onSubmit={(e) => { e.preventDefault(); void send(input); }}
          >
            <label htmlFor="assistant-input" className="sr-only">Ask Aurora Intelligence</label>
            <input
              id="assistant-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about services, booking…"
              maxLength={500}
              autoComplete="off"
              className="min-w-0 flex-1 rounded-md border border-outline bg-white px-3 py-2.5 text-sm outline-none placeholder:text-on-surface-variant/70 focus:border-primary"
            />
            <Button type="submit" disabled={busy || !input.trim()} aria-label="Send message" className="px-3.5">
              <Send size={16} aria-hidden="true" />
            </Button>
          </form>
        </div>
      )}
    </>
  );
}
