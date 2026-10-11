import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Badge, Button, Card, DateTimeField, EmptyState, Price, TextField } from "../components/ui";
import { MiniMap } from "../components/MiniMap";
import { api, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatDateTime, formatSlot, parseSlotInput } from "../lib/format";
import type { Booking } from "../lib/types";

interface History {
  status: string;
  by_role: string;
  note: string;
  at: string;
}

const LABELS: Record<string, string> = {
  pending: "Requested",
  "awaiting-worker": "Finding your pro",
  confirmed: "Confirmed",
  "en-route": "Pro en route",
  "in-progress": "In progress",
  "awaiting-confirmation": "Completion review",
  completed: "Completed",
  cancelled: "Cancelled",
  disputed: "Disputed",
};

export default function Track() {
  const { id } = useParams();
  const { user, can } = useAuth();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [history, setHistory] = useState<History[]>([]);
  const [error, setError] = useState("");
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [reviewMsg, setReviewMsg] = useState("");
  const [reviewOk, setReviewOk] = useState(false);
  const [reviewDone, setReviewDone] = useState(false);
  const [newSlot, setNewSlot] = useState("");
  const [rescheduling, setRescheduling] = useState(false);
  const [reschedBusy, setReschedBusy] = useState(false);
  const [reqOpen, setReqOpen] = useState(false);
  const [reqSlot, setReqSlot] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [reqBusy, setReqBusy] = useState(false);
  const [requests, setRequests] = useState<{ id: string; status: string; proposed_slot: string; requested_role: string; reason: string }[]>([]);
  const seqRef = useRef(0);

  function reload() {
    const my = ++seqRef.current;
    api<{ booking: Booking; history: History[] }>(`/api/bookings/${id}`)
      .then((d) => {
        if (seqRef.current !== my) return;
        setBooking(d.booking); setHistory(d.history);
      })
      .catch((e) => {
        if (seqRef.current !== my) return;
        setError(e instanceof Error ? e.message : "Not found");
      });
    api<{ requests: typeof requests }>(`/api/bookings/${id}/reschedule-requests`)
      .then((d) => { if (seqRef.current === my) setRequests(d.requests); })
      .catch(() => {});
  }

  useEffect(reload, [id]);

  // Keep live bookings fresh: poll while active + refetch on focus.
  // Offline-safe: skip polling when the device is offline.
  const status = booking?.status;
  useEffect(() => {
    if (!status || ["completed", "cancelled"].includes(status)) return;
    const t = window.setInterval(() => {
      if (typeof navigator !== "undefined" && "onLine" in navigator && !navigator.onLine) return;
      if (document.visibilityState === "visible") reload();
    }, 20000);
    const onFocus = () => {
      if (typeof navigator !== "undefined" && "onLine" in navigator && !navigator.onLine) return;
      reload();
    };
    const onVisible = () => { if (document.visibilityState === "visible") onFocus(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, status]);

  async function transition(to: string, extra: Record<string, unknown> = {}) {
    setError("");
    try {
      await post(`/api/bookings/${id}/transition`, { to, ...extra });
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    }
  }

  async function submitReview() {
    setReviewMsg("");
    setReviewOk(false);
    try {
      await post("/api/reviews", { bookingId: id, rating, text: reviewText });
      setReviewOk(true);
      setReviewDone(true);
      setReviewMsg("Thanks — your review is live.");
    } catch (e) {
      setReviewOk(false);
      setReviewMsg(e instanceof Error ? e.message : "Could not submit review");
    }
  }

  async function reschedule() {
    const iso = parseSlotInput(newSlot);
    if (!iso) {
      setError("Use yyyy/mm/dd HH:MM.");
      return;
    }
    if (new Date(iso).getTime() < Date.now() + 3600 * 1000) {
      setError("Pick a slot at least an hour ahead.");
      return;
    }
    setError("");
    setReschedBusy(true);
    try {
      await api(`/api/bookings/${id}/slot`, {
        method: "PUT",
        body: JSON.stringify({ slot: iso }),
      });
      setRescheduling(false);
      setNewSlot("");
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Reschedule failed");
    } finally {
      setReschedBusy(false);
    }
  }

  const pendingReq = requests.find((r) => r.status === "pending");

  async function requestReschedule() {
    const iso = parseSlotInput(reqSlot);
    if (!iso) {
      setError("Use yyyy/mm/dd HH:MM.");
      return;
    }
    if (new Date(iso).getTime() < Date.now() + 3600 * 1000) {
      setError("Propose a slot at least an hour ahead.");
      return;
    }
    setError("");
    setReqBusy(true);
    try {
      await post(`/api/bookings/${id}/reschedule-requests`, {
        proposedSlot: iso, reason: reqReason.trim(),
      });
      setReqOpen(false);
      setReqSlot("");
      setReqReason("");
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setReqBusy(false);
    }
  }

  if (error && !booking) {
    return <div className="wrap py-12"><EmptyState title="Booking not found" body={error} /></div>;
  }
  if (!booking) return (
    <div role="status" aria-label="Loading booking" className="wrap space-y-3 py-12">
      <div className="skeleton h-8 w-1/2 rounded-md" aria-hidden="true" />
      <div className="skeleton h-48 rounded-lg" aria-hidden="true" />
      <span className="sr-only">Loading…</span>
    </div>
  );

  // Actions mirror the backend gates: direct moves for the owner/dispatch,
  // requests for owner + assigned pro + dispatch, cancel/dispute for owner.
  // Showing a button the API would 403 is worse than hiding it.
  const isOwner = user?.id === booking.customer_id;
  const isPro = booking.worker_id != null && user?.id === booking.worker_id;
  const isDispatch = can("bookings.assign");
  const canMove = isOwner || isDispatch;
  const canRequest = isOwner || isPro || isDispatch;
  const canCancel = isOwner || isDispatch;
  const canDispute = isOwner;

  return (
    <div className="fade-up">
      <div className="wrap py-8">
        <Link to="/dashboard" className="text-sm font-bold text-primary hover:underline">← All bookings</Link>
        <div className="mt-4 grid items-start gap-5 lg:grid-cols-[1fr_320px]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-semibold md:text-3xl">{booking.service_name}</h1>
              <Badge tone={booking.status === "completed" ? "success" : booking.status === "cancelled" ? "warning" : booking.status === "disputed" ? "error" : "info"}>
                {isPro && booking.status === "awaiting-worker" ? "Open for pros" : (LABELS[booking.status] ?? booking.status)}
              </Badge>
            </div>
            <p className="mt-1 font-mono text-sm text-on-surface-variant">{booking.booking_no}</p>
            <ol className="mt-6 space-y-0">
              {history.map((h, i) => (
                <li key={i} className="relative border-l-2 border-outline pb-5 pl-5 last:pb-0">
                  <span aria-hidden="true" className="absolute top-0.5 -left-[7px] size-3 rounded-full bg-primary" />
                  <p className="text-sm font-bold">{LABELS[h.status] ?? h.status}</p>
                  <p className="text-xs text-on-surface-variant">
                    {formatDateTime(h.at)} · by {h.by_role}{h.note ? ` — ${h.note}` : ""}
                  </p>
                </li>
              ))}
            </ol>
            {error && <p role="alert" className="mt-4 rounded-md bg-error-container p-3 text-sm font-medium text-error">{error}</p>}
            <div className="mt-6 flex flex-wrap gap-2">
              {["pending", "awaiting-worker"].includes(booking.status) && canMove && (
                <>
                  <Button variant="outline" onClick={() => setRescheduling((r) => !r)}>Reschedule</Button>
                  <Button variant="outline" onClick={() => { if (window.confirm("Cancel this booking?")) transition("cancelled", { note: "cancelled by customer" }); }}>Cancel booking</Button>
                </>
              )}
              {["confirmed", "en-route", "in-progress"].includes(booking.status) && canRequest && (
                <Button variant="outline" onClick={() => setReqOpen((r) => !r)}>Request new time</Button>
              )}
              {["confirmed", "en-route", "in-progress"].includes(booking.status) && canCancel && (
                <Button variant="outline" onClick={() => { if (window.confirm("Cancel this booking?")) transition("cancelled", { note: "cancelled by customer" }); }}>Cancel booking</Button>
              )}
              {["in-progress", "awaiting-confirmation"].includes(booking.status) && canDispute && (
                <Button variant="outline" onClick={() => { if (window.confirm("Report a problem with this booking?")) transition("disputed", { note: "raised by customer" }); }}>Report a problem</Button>
              )}
              {["completed", "cancelled"].includes(booking.status) && (
                <Link to={`/book/${booking.service_id}`} className="inline-flex items-center justify-center gap-1.5 rounded-md bg-pine-950 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-pine-800 active:scale-[0.98]">Book again</Link>
              )}
            </div>
            {rescheduling && canMove && (
              <Card className="mt-3 flex flex-col gap-2 p-4 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label htmlFor="new-slot" className="mb-1.5 block text-sm font-semibold">New slot (at least an hour ahead)</label>
                  <DateTimeField id="new-slot" value={newSlot} onChange={setNewSlot} />
                </div>
                <Button onClick={reschedule} disabled={!parseSlotInput(newSlot) || reschedBusy}>{reschedBusy ? "Moving…" : "Confirm move"}</Button>
              </Card>
            )}
            {pendingReq && (
              <p role="status" className="mt-3 rounded-md bg-warning-container p-3 text-sm font-medium">
                New time pending review: {formatDateTime(pendingReq.proposed_slot)} — {isPro
                  ? "the admin confirms it with the customer."
                  : isOwner
                    ? "the admin confirms it with your pro."
                    : "review it in the admin dispatch queue."}
              </p>
            )}
            {reqOpen && !pendingReq && canRequest && (
              <Card className="mt-3 space-y-2 p-4">
                <div>
                  <label htmlFor="req-slot" className="mb-1.5 block text-sm font-semibold">Proposed new time (at least an hour ahead)</label>
                  <DateTimeField id="req-slot" value={reqSlot} onChange={setReqSlot} />
                </div>
                <div>
                  <label htmlFor="req-reason" className="mb-1.5 block text-sm font-semibold">Reason (sent to the admin)</label>
                  <TextField id="req-reason" value={reqReason} onChange={(e) => setReqReason(e.target.value)}
                    placeholder="e.g. Family emergency, need next-day morning" maxLength={500} />
                </div>
                <Button onClick={requestReschedule} disabled={!parseSlotInput(reqSlot) || reqBusy}>{reqBusy ? "Sending…" : "Send request"}</Button>
              </Card>
            )}
            {booking.status === "completed" && isOwner && (
              <Card className="mt-6 p-5">
                <p className="font-bold">Rate this job</p>
                <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Rating">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button key={s} type="button" onClick={() => setRating(s)} aria-label={`${s} stars`} aria-pressed={rating === s}
                      className={`rounded-md px-2.5 py-1.5 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${rating === s ? "bg-pine-950 text-white" : "bg-surface-container"}`}>
                      {s}
                    </button>
                  ))}
                </div>
                <label htmlFor="review-text" className="mt-2 block text-sm font-semibold">Your review</label>
                <textarea id="review-text" value={reviewText} onChange={(e) => setReviewText(e.target.value)}
                  placeholder="How was the work?" rows={3}
                  className="mt-2 w-full rounded-md border border-outline px-3.5 py-2.5 text-sm outline-none focus:border-primary" />
                <Button className="mt-2" onClick={submitReview} disabled={reviewDone}>{reviewDone ? "Review submitted" : "Submit review"}</Button>
                {reviewMsg && <p role={reviewOk ? "status" : "alert"} className="mt-2 text-sm font-medium">{reviewMsg}</p>}
              </Card>
            )}
          </div>
          <aside>
            <Card className="p-5 text-sm">
              <dl className="space-y-2.5">
                <div className="flex justify-between"><dt className="text-on-surface-variant">Pro</dt><dd className="font-semibold">{booking.worker_name ?? "Assigning…"}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Address</dt><dd className="text-right font-semibold">{booking.address_text}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Slot</dt><dd className="font-semibold">{formatSlot(booking.slot)}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Estimate</dt><dd><Price paisa={booking.estimate_paisa} /></dd></div>
                {booking.final_paisa != null && <div className="flex justify-between border-t border-outline pt-2"><dt className="text-on-surface-variant">Final</dt><dd><Price paisa={booking.final_paisa} /></dd></div>}
                <div className="flex justify-between"><dt className="text-on-surface-variant">Payment</dt><dd className="font-semibold capitalize">{booking.payment_method} · {booking.payment_status}</dd></div>
              </dl>
              <p className="mt-3 rounded-md bg-info-container p-3 text-xs leading-relaxed text-info">
                {isPro
                  ? "The completion code goes to the customer — issue it from your pro portal when the work actually ends, and ask them to read it out."
                  : isOwner
                    ? "Completion needs your one-time code — sent to your notifications when the work ends. Share it only when the work is actually done. Problems after completion go through a support ticket linked to this booking."
                    : "Completion is verified by a one-time code sent to the customer when the work ends."}
              </p>
              {booking.lat != null && booking.lng != null && (
                <div className="mt-3">
                  <p className="mb-1.5 text-xs font-bold text-on-surface-variant uppercase">Job location</p>
                  <MiniMap pin={{ lat: booking.lat, lng: booking.lng }} />
                </div>
              )}
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}
