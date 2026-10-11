import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BadgeCheck } from "lucide-react";
import { Badge, Button, Card, EmptyState, PageHero, Price, safeAppLink } from "../components/ui";
import { api, post } from "../lib/api";
import { formatDate, formatSlot } from "../lib/format";
import type { Booking, QuoteRequest } from "../lib/types";

function statusTone(status: string): "info" | "success" | "warning" | "error" {
  if (status === "completed") return "success";
  if (status === "cancelled") return "warning";
  if (status === "disputed") return "error";
  if (status === "confirmed" || status === "in_progress") return "success";
  return "info";
}

interface Invite {
  id: string;
  name: string;
  email: string;
  expires_at: string;
  created_at: string;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [quotes, setQuotes] = useState<QuoteRequest[]>([]);
  const [balance, setBalance] = useState(0);
  const [rules, setRules] = useState({ redeemPoints: 100, redeemDiscountPaisa: 5000 });
  const [notes, setNotes] = useState<{ id: string; title: string; body: string; link?: string | null; is_read: boolean }[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [retryAction, setRetryAction] = useState<(() => void) | null>(null);

  function reload() {
    setLoadError("");
    api<{ bookings: Booking[] }>("/api/bookings/mine").then((d) => setBookings(d.bookings)).catch(() => setLoadError("Couldn't load your bookings."));
    api<{ requests: QuoteRequest[] }>("/api/quotes/requests/mine").then((d) => setQuotes(d.requests)).catch(() => setLoadError("Couldn't load your quote requests."));
    api<{ balance: number }>("/api/rewards/mine").then((d) => setBalance(d.balance)).catch(() => {});
    api<{ redeemPoints: number; redeemDiscountPaisa: number }>("/api/settings")
      .then((d) => setRules({ redeemPoints: d.redeemPoints, redeemDiscountPaisa: d.redeemDiscountPaisa }))
      .catch(() => {});
    api<{ notifications: typeof notes }>("/api/notifications").then((d) => setNotes(d.notifications)).catch(() => {});
    api<{ invites: Invite[] }>("/api/worker/invites/mine").then((d) => setInvites(d.invites)).catch(() => {});
  }

  useEffect(reload, []);

  async function acceptInvite(id: string) {
    setActionError("");
    setRetryAction(null);
    try {
      await post(`/api/worker/invites/${id}/accept`, {});
      navigate("/worker", { replace: true });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not accept");
      setRetryAction(() => () => acceptInvite(id));
    }
  }

  async function acceptProposal(proposalId: string) {
    setActionError("");
    setRetryAction(null);
    try {
      const out = await post<{ bookingNo: string }>("/api/quotes/proposals/" + proposalId + "/accept", {});
      navigate(`/track/${out.bookingNo}`);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Could not accept");
      setRetryAction(() => () => acceptProposal(proposalId));
    }
  }

  const upcoming = bookings.filter((b) => !["completed", "cancelled"].includes(b.status));
  const done = bookings.filter((b) => ["completed", "cancelled"].includes(b.status));
  const activeQuotes = quotes.filter((q) => q.status !== "accepted" && q.status !== "cancelled");
  const pastQuotes = quotes.filter((q) => q.status === "accepted" || q.status === "cancelled");
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyShown, setHistoryShown] = useState(5);
  const [upcomingShown, setUpcomingShown] = useState(5);
  const q = historyQuery.trim().toLowerCase();
  const matches = (service: string | undefined, no: string, status: string) =>
    (service ?? "").toLowerCase().includes(q) || no.toLowerCase().includes(q) || status.includes(q);
  const filteredUpcoming = q
    ? upcoming.filter((b) => matches(b.service_name, b.booking_no, b.status))
    : upcoming;
  const filteredDone = q
    ? done.filter((b) => matches(b.service_name, b.booking_no, b.status))
    : done;

  return (
    <div className="fade-up">
      <PageHero eyebrow="Customer portal" title="Your bookings" body="Track jobs live, compare quote proposals, and spend loyalty points." />
      <div className="wrap grid items-start gap-5 py-8 lg:grid-cols-[1fr_300px]">
        <div className="space-y-8">
          {loadError && (
            <p role="alert" className="flex flex-wrap items-center gap-2 rounded-md bg-error-container p-3.5 text-sm font-medium text-error">
              {loadError}
              <Button variant="outline" onClick={reload}>Retry</Button>
            </p>
          )}
          {actionError && (
            <p role="alert" className="flex flex-wrap items-center gap-2 rounded-md bg-error-container p-3.5 text-sm font-medium text-error">
              {actionError}
              {retryAction && <Button variant="outline" onClick={() => retryAction()}>Retry</Button>}
            </p>
          )}
          {invites.length > 0 && (
            <section aria-label="Professional invitations">
              {invites.map((inv) => (
                <Card key={inv.id} className="border-l-4 border-l-success p-5">
                  <p className="flex items-center gap-1.5 font-bold">
                    <BadgeCheck size={18} aria-hidden="true" className="text-success" />
                    Invited as a professional
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
                    Our office verified your application. Accept to open the pro portal —
                    verification decides when you start receiving jobs. Expires {formatDate(inv.expires_at)}.
                  </p>
                  <Button className="mt-3" onClick={() => acceptInvite(inv.id)}>Accept & open pro portal</Button>
                </Card>
              ))}
            </section>
          )}
          <section>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-xl font-semibold">Upcoming ({filteredUpcoming.length})</h2>
              {(upcoming.length > 3 || done.length > 3) && (
                <label className="text-xs font-semibold text-on-surface-variant">
                  Filter bookings
                  <input
                    value={historyQuery}
                    onChange={(e) => { setHistoryQuery(e.target.value); setHistoryShown(5); setUpcomingShown(5); }}
                    placeholder="Booking no, service, status…"
                    aria-label="Filter bookings"
                    className="ml-2 rounded-md border border-outline bg-white px-2.5 py-1.5 text-xs text-on-surface outline-none placeholder:text-on-surface-variant/70 focus:border-primary"
                  />
                </label>
              )}
            </div>
            {filteredUpcoming.length === 0 ? (
              <div className="mt-3"><EmptyState title={upcoming.length === 0 ? "Nothing scheduled" : "No matches"} body={upcoming.length === 0 ? "Book a fixed service or request a quote for complex work." : "Try a different booking number, service or status."} /></div>
            ) : (
              <div className="mt-3 space-y-3">
                {filteredUpcoming.slice(0, upcomingShown).map((b) => (
                  <Card key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-bold">{b.service_name} · <span className="font-mono text-sm">{b.booking_no}</span></p>
                      <p className="text-sm text-on-surface-variant">{formatSlot(b.slot)} · {b.worker_name ?? "Assigning a pro…"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={statusTone(b.status)}>{b.status}</Badge>
                      <Link to={`/track/${b.booking_no}`} className="inline-flex items-center justify-center gap-1.5 rounded-md border border-outline bg-white px-4 py-2.5 text-sm font-bold transition hover:border-pine-800">Track</Link>
                    </div>
                  </Card>
                ))}
              </div>
            )}
            {filteredUpcoming.length > upcomingShown && (
              <Button type="button" variant="ghost" className="mt-3" onClick={() => setUpcomingShown((n) => n + 5)}>
                Show more ({filteredUpcoming.length - upcomingShown} remaining)
              </Button>
            )}
          </section>
          {activeQuotes.length > 0 && (
            <section>
              <h2 className="font-display text-xl font-semibold">Quotes waiting on you ({activeQuotes.length})</h2>
              <div className="mt-3 space-y-3">
                {activeQuotes.map((q) => (
                  <Card key={q.id} className="p-4">
                    <p className="font-bold">Quote: {q.title}</p>
                    {(q.proposals ?? []).length === 0 && (
                      <p className="mt-1 text-sm text-on-surface-variant">Verified pros in Damak are reviewing your request.</p>
                    )}
                    {(q.proposals ?? []).map((p) => (
                      <div key={p.id} className="mt-3 rounded-md bg-surface-container/60 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Price paisa={p.price_paisa} />
                          {p.approved ? <Badge tone="success">Approved</Badge> : <Badge tone="warning">Admin review</Badge>}
                        </div>
                        <p className="mt-2 text-sm">{p.scope}</p>
                        <p className="mt-1 text-xs text-on-surface-variant">Available: {p.availability}</p>
                        <Button className="mt-3" disabled={!p.approved} onClick={() => acceptProposal(p.id)}>
                          {p.approved ? "Accept & book" : "Awaiting approval"}
                        </Button>
                      </div>
                    ))}
                  </Card>
                ))}
              </div>
            </section>
          )}
          {pastQuotes.length > 0 && (
            <details>
              <summary className="cursor-pointer font-display text-xl font-semibold">Past quotes ({pastQuotes.length})</summary>
              <div className="mt-3 space-y-3">
                {pastQuotes.map((q) => (
                  <Card key={q.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-bold">{q.title}</p>
                      <p className="text-xs text-on-surface-variant">{(q.proposals ?? []).length} proposal(s)</p>
                    </div>
                    <Badge tone={q.status === "accepted" ? "success" : "warning"}>{q.status}</Badge>
                  </Card>
                ))}
              </div>
            </details>
          )}
          {filteredDone.length > 0 && (
          <section>
            <h2 className="font-display text-xl font-semibold">History ({filteredDone.length})</h2>
            <div className="mt-3 space-y-3">
                {filteredDone.slice(0, historyShown).map((b) => (
                <Card key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <p className="font-bold">{b.service_name} · <span className="font-mono text-sm">{b.booking_no}</span></p>
                  <div className="flex items-center gap-2">
                    <Badge tone={statusTone(b.status)}>{b.status}</Badge>
                    <Link to={`/track/${b.booking_no}`} className="inline-flex items-center justify-center gap-1.5 rounded-md border border-outline bg-white px-4 py-2.5 text-sm font-bold transition hover:border-pine-800">Receipt</Link>
                  </div>
                </Card>
              ))}
            </div>
            {filteredDone.length > historyShown && (
              <Button type="button" variant="ghost" className="mt-3" onClick={() => setHistoryShown((n) => n + 5)}>
                Show more ({filteredDone.length - historyShown} remaining)
              </Button>
            )}
          </section>
          )}
        </div>
        <aside className="space-y-4">
          <div className="rounded-lg bg-pine-950 p-5 text-white">
            <p className="text-xs font-extrabold tracking-widest text-marigold-300 uppercase">Loyalty</p>
            <p className="font-display mt-1 text-4xl font-semibold">{balance} <span className="text-lg">pts</span></p>
            <p className="mt-1 text-xs text-white/70">{rules.redeemPoints} pts = Rs {rules.redeemDiscountPaisa / 100} off at checkout. Earned only on completed jobs.</p>
            <Link to="/rewards" className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-md bg-marigold-300 px-3 py-1.5 text-xs font-extrabold text-pine-950 transition hover:brightness-105 active:scale-[0.98]">View rewards</Link>
          </div>
          <Card className="p-5">
            <p className="font-bold">Notifications</p>
            <ul className="mt-2 space-y-2 text-sm">
              {notes.length === 0 && <li className="text-on-surface-variant">All caught up.</li>}
              {notes.slice(0, 8).map((n) => {
                const to = safeAppLink(n.link);
                return (
                  <li key={n.id} className="rounded-md bg-surface-container p-2.5">
                    <p className="font-bold">{n.title}</p>
                    <p className="text-xs text-on-surface-variant">{n.body}</p>
                    {to && <Link to={to} className="mt-1 inline-block text-xs font-bold text-primary hover:underline">Open →</Link>}
                  </li>
                );
              })}
            </ul>
            {notes.length > 0 && (
              <Link to="/notifications" className="mt-2 inline-block text-sm font-bold text-primary hover:underline">View all notifications</Link>
            )}
          </Card>
          <Link to="/profile" className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-outline bg-white px-4 py-2.5 text-sm font-bold transition hover:border-pine-800">Addresses &amp; profile</Link>
        </aside>
      </div>
    </div>
  );
}

