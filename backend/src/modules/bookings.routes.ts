import { Router } from "express";
import { z } from "zod";
import { pool, query } from "../db/pool.js";
import { validate } from "../middleware/validate.js";
import { ah } from "../middleware/async.js";
import { requireAuth, requireRole, requireAnyPermission, requireCustomerOrder, effectivePermissions } from "../middleware/auth.js";
import { canTransition, type BookingStatus } from "../utils/transitions.js";
import { calcCommission, earnPoints } from "../utils/money.js";
import {
  OUTSIDE_DAMAK,
  closedWardMessage,
  isDamakCity,
  mentionsDamak,
  parseWard,
  serviceServesDamak,
} from "../utils/coverage.js";
import { notify } from "../services/notify.js";
import { maybeRewardReferral } from "../services/referrals.js";
import { pushToStaff, pushToUser } from "../services/push.js";
import { isBookingNo, isUuid, resolveBookingId } from "../utils/booking.js";
import { inDamakPin, OUTSIDE_PIN, validPin } from "../utils/geo.js";

const router = Router();

import { randomInt } from "node:crypto";

async function bookingNo(): Promise<string> {
  // 6 digits from a CSPRNG — 900k values, not enumerable like BK-1000..9999.
  // The fallback stays numeric so every number remains resolvable.
  for (let i = 0; i < 60; i++) {
    const no = `BK-${String(randomInt(100000, 1000000))}`;
    const r = await query(`SELECT id FROM bookings WHERE booking_no = $1`, [no]);
    if (r.rowCount === 0) return no;
  }
  return `BK-${String(randomInt(10000000, 100000000))}`;
}

const createSchema = z.object({
  serviceId: z.string().uuid(),
  addressId: z.string().uuid().optional(),
  addressText: z.string().trim().max(300).optional(),
  slot: z.string().datetime({ offset: true }),
  instructions: z.string().trim().min(10).max(2000),
  paymentMethod: z.enum(["cash", "esewa", "khalti"]),
  useRewards: z.boolean().default(false),
  // Optional booking-level pin override (checkout map). Coverage still gates on city/ward.
  lat: z.number().min(26).max(31).nullable().optional(),
  lng: z.number().min(80).max(89).nullable().optional(),
});

/** Customer creates a booking. Commission rate snapshotted from the category. */
router.post(
  "/bookings",
  requireAuth,
  requireCustomerOrder,
  validate(createSchema),
  ah(async (req, res) => {
    const f = req.body as z.infer<typeof createSchema>;
    const userId = req.user!.id;
    if (new Date(f.slot).getTime() < Date.now()) {
      return res.status(400).json({ error: "Slot must be in the future" });
    }
    const svc = await query<{
      id: string; base_price_paisa: string; category_id: string; commission_bps: number; areas: string[];
    }>(
      `SELECT s.id, s.base_price_paisa, s.category_id, s.areas, c.commission_bps
       FROM services s JOIN categories c ON c.id = s.category_id
       WHERE s.id = $1 AND s.is_active = true`,
      [f.serviceId],
    );
    if (svc.rowCount === 0) return res.status(404).json({ error: "Service not available" });
    const service = svc.rows[0];
    if (!serviceServesDamak(service.areas)) {
      return res.status(400).json({ error: "This service is not offered in Damak." });
    }
    const estimate = Number(service.base_price_paisa);

    // Strict Damak-only gate — re-validated server-side on every booking.
    let addressText = (f.addressText ?? "").trim();
    let ward: number | null = null;
    let addressLat: number | null = null;
    let addressLng: number | null = null;
    if (f.addressId) {
      const a = await query<{ line: string; city: string; ward: number | null; lat: number | null; lng: number | null }>(
        `SELECT line, city, ward, lat, lng FROM addresses WHERE id = $1 AND user_id = $2`,
        [f.addressId, userId],
      );
      if (a.rowCount === 0) return res.status(400).json({ error: "Unknown address" });
      if (!isDamakCity(a.rows[0].city)) return res.status(400).json({ error: OUTSIDE_DAMAK });
      ward = a.rows[0].ward ?? parseWard(a.rows[0].line);
      addressText = `${a.rows[0].line}, Damak`;
      addressLat = a.rows[0].lat;
      addressLng = a.rows[0].lng;
    } else {
      if (!addressText) return res.status(400).json({ error: "Address is required" });
      if (!mentionsDamak(addressText)) return res.status(400).json({ error: OUTSIDE_DAMAK });
      ward = parseWard(addressText);
    }
    if (ward !== null) {
      const open = await query<{ is_open: boolean }>(`SELECT is_open FROM coverage_wards WHERE ward = $1`, [ward]);
      if (open.rowCount === 0 || !open.rows[0].is_open) {
        return res.status(400).json({ error: closedWardMessage(ward) });
      }
    }
    // Booking-level pin wins when the checkout map was used; otherwise the address pin.
    if (f.lat != null || f.lng != null) {
      if (!validPin(f.lat ?? null, f.lng ?? null)) {
        return res.status(400).json({ error: "Map pin is outside Nepal — pick a Damak location" });
      }
      if (!inDamakPin(f.lat ?? null, f.lng ?? null)) {
        return res.status(400).json({ error: OUTSIDE_PIN });
      }
      addressLat = f.lat ?? null;
      addressLng = f.lng ?? null;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const settings = await client.query<{ value: Record<string, number> }>(`SELECT value FROM settings WHERE id = 'platform'`);
      const rules = settings.rows[0]?.value ?? {};
      const redeemPoints = rules.redeemPoints ?? 100;
      const redeemDiscount = rules.redeemDiscountPaisa ?? 5000;
      let discount = 0;
      let no = await bookingNo();
      let b;
      const insertSql = `INSERT INTO bookings(booking_no, customer_id, service_id, status, address_id, address_text, ward, lat, lng,
        slot, instructions, estimate_paisa, discount_paisa, payment_method, payment_status, commission_bps)
        VALUES ($1,$2,$3,'pending',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id, booking_no`;
      const params = [no, userId, f.serviceId, f.addressId ?? null, addressText, ward, addressLat, addressLng, f.slot,
        f.instructions, estimate, Math.min(discount, estimate), f.paymentMethod,
        f.paymentMethod === "cash" ? "unpaid" : "pending-verification", service.commission_bps];
      try {
        b = await client.query(insertSql, params);
      } catch (e) {
        if ((e as { code?: string }).code !== "23505") throw e;
        no = await bookingNo();
        b = await client.query(insertSql, [no, ...params.slice(1)]);
      }
      const bookingId = (b.rows[0] as { id: string }).id;
      if (f.useRewards) {
        // Lock the redeemer: two concurrent checkouts must not both spend
        // the same points. The redeem row carries the booking ref so a
        // later cancel/refund can return exactly these points.
        await client.query(`SELECT id FROM users WHERE id = $1 FOR UPDATE`, [userId]);
        const bal = await client.query<{ pts: number }>(
          `SELECT COALESCE(SUM(points), 0)::int AS pts FROM reward_ledger WHERE user_id = $1`, [userId]);
        if (bal.rows[0].pts < redeemPoints) {
          await client.query("ROLLBACK");
          return res.status(400).json({ error: `Not enough points (${redeemPoints} needed)` });
        }
        await client.query(
          `INSERT INTO reward_ledger(user_id, points, kind, reason, ref_booking_id)
           VALUES ($1, $2, 'redeem', 'Checkout discount', $3)`,
          [userId, -redeemPoints, bookingId]);
        discount = redeemDiscount;
        const capped = Math.min(discount, estimate);
        await client.query(`UPDATE bookings SET discount_paisa = $1 WHERE id = $2`, [capped, bookingId]);
        await client.query(`UPDATE payments SET amount_paisa = $1 WHERE booking_id = $2`, [Math.max(0, estimate - capped), bookingId]);
        discount = capped;
      }
      await client.query(
        `INSERT INTO booking_events(booking_id, status, by_role, by_user_id) VALUES ($1, 'pending', 'customer', $2)`,
        [bookingId, userId]);
      await client.query(
        `INSERT INTO payments(booking_id, provider, amount_paisa, status) VALUES ($1, $2, $3, 'pending')`,
        [bookingId, f.paymentMethod, Math.max(0, estimate - discount)]);
      await client.query("COMMIT");
      return res.status(201).json({ ok: true, bookingNo: no, id: bookingId, discountPaisa: discount });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }),
);

router.get("/bookings/mine", requireAuth, ah(async (req, res) => {
  const r = await query(
    `SELECT b.*, s.name AS service_name, u.name AS worker_name
     FROM bookings b LEFT JOIN services s ON s.id = b.service_id
     LEFT JOIN users u ON u.id = b.worker_id
     WHERE b.customer_id = $1 ORDER BY b.created_at DESC LIMIT 100`,
    [req.user!.id]);
  return res.json({ bookings: r.rows });
}));

function bookingKey(id: string): { column: string; value: string } | null {
  if (isBookingNo(id)) return { column: "booking_no", value: id };
  if (isUuid(id)) return { column: "id", value: id };
  return null;
}

router.get("/bookings/:id", requireAuth, ah(async (req, res) => {
  const key = bookingKey(req.params.id);
  if (!key) return res.status(400).json({ error: "Invalid request" });
  const r = await query(
    `SELECT b.*, s.name AS service_name, s.description AS service_description,
            u.name AS worker_name, c.name AS category_name, cu.phone AS customer_phone
     FROM bookings b LEFT JOIN services s ON s.id = b.service_id
     LEFT JOIN users u ON u.id = b.worker_id
     LEFT JOIN categories c ON c.id = s.category_id
     LEFT JOIN users cu ON cu.id = b.customer_id
     WHERE b.${key.column} = $1`, [key.value]);
  if (r.rowCount === 0) return res.status(404).json({ error: "Not found" });
  const b = r.rows[0] as Record<string, unknown>;
  const roles = req.user!.roles;
  const mine = b.customer_id === req.user!.id || b.worker_id === req.user!.id || roles.includes("ADMIN") ||
    (roles.includes("SUB_ADMIN") && (await effectivePermissions(req.user!.id)).includes("bookings.view"));
  // Same 404 whether missing or not yours — booking numbers aren't enumerable,
  // and this keeps existence private.
  if (!mine) return res.status(404).json({ error: "Not found" });
  const events = await query(
    `SELECT status, by_role, note, created_at AS at FROM booking_events WHERE booking_id = $1 ORDER BY created_at, id`, [b.id]);
  const assigns = await query(
    `SELECT a.*, u.name AS worker_name FROM assignments a LEFT JOIN users u ON u.id = a.worker_user_id
     WHERE booking_id = $1 ORDER BY created_at, a.id`, [b.id]);
  return res.json({ booking: b, history: events.rows, assignments: assigns.rows });
}));
/**
 * Reschedule to a new future slot. Customers before pro confirmation,
 * admins any time before completion. Recorded in the timeline.
 */
router.put(
  "/bookings/:id/slot",
  requireAuth,
  validate(z.object({ slot: z.string().datetime({ offset: true }) })),
  ah(async (req, res) => {
    const f = req.body as { slot: string };
    if (new Date(f.slot).getTime() < Date.now() + 3600_000) {
      return res.status(400).json({ error: "Pick a slot at least an hour ahead" });
    }
    const key = bookingKey(req.params.id);
    if (!key) return res.status(400).json({ error: "Invalid request" });
    const r = await query<{ id: string; customer_id: string; status: string }>(
      `SELECT id, customer_id, status FROM bookings WHERE ${key.column} = $1`, [key.value]);
    if (r.rowCount === 0) return res.status(404).json({ error: "Not found" });
    const b = r.rows[0];
    const roles = req.user!.roles;
    const isSuper = roles.includes("ADMIN");
    const isStaffDispatcher = !isSuper && roles.includes("SUB_ADMIN") &&
      (await effectivePermissions(req.user!.id)).includes("bookings.assign");
    const isAdmin = isSuper || isStaffDispatcher;
    const isOwner = b.customer_id === req.user!.id;
    if (!isAdmin && !isOwner) return res.status(403).json({ error: "Forbidden" });
    if (["completed", "cancelled"].includes(b.status)) {
      return res.status(409).json({ error: `Cannot reschedule a ${b.status} booking` });
    }
    // Once a pro has confirmed, moving the slot needs the other side's
    // consent — both sides request through the admin from here on.
    if (!isAdmin && !["pending", "awaiting-worker"].includes(b.status)) {
      return res.status(409).json({ error: `Cannot move directly while ${b.status} — send a reschedule request for admin review` });
    }
    await query(`UPDATE bookings SET slot = $1, updated_at = now() WHERE id = $2`, [f.slot, b.id]);
    await query(
      `INSERT INTO booking_events(booking_id, status, by_role, by_user_id, note) VALUES ($1, $2, $3, $4, $5)`,
      [b.id, b.status, isAdmin ? "admin" : "customer", req.user!.id, `Rescheduled`]);
    return res.json({ ok: true });
  }),
);

/**
 * Reschedule request: after confirmation neither side moves the slot
 * directly. The assigned pro or the customer proposes a new slot with a
 * reason; an admin approves (slot moves, both sides notified) or rejects.
 * One pending request per booking.
 */
const rescheduleRequestSchema = z.object({
  proposedSlot: z.string().datetime({ offset: true }),
  reason: z.string().trim().max(500).default(""),
});

router.post(
  "/bookings/:id/reschedule-requests",
  requireAuth,
  validate(rescheduleRequestSchema),
  ah(async (req, res) => {
    const f = req.body as { proposedSlot: string; reason: string };
    if (new Date(f.proposedSlot).getTime() < Date.now() + 3600_000) {
      return res.status(400).json({ error: "Propose a slot at least an hour ahead" });
    }
    const key = bookingKey(req.params.id);
    if (!key) return res.status(400).json({ error: "Invalid request" });
    const r = await query<{ id: string; customer_id: string; worker_id: string | null; status: string }>(
      `SELECT id, customer_id, worker_id, status FROM bookings WHERE ${key.column} = $1`, [key.value]);
    if (r.rowCount === 0) return res.status(404).json({ error: "Not found" });
    const b = r.rows[0];
    if (["completed", "cancelled"].includes(b.status)) {
      return res.status(409).json({ error: `Cannot reschedule a ${b.status} booking` });
    }
    const roles = req.user!.roles;
    const uid = req.user!.id;
    const isOwner = b.customer_id === uid;
    const isAssignedPro = b.worker_id === uid && roles.includes("WORKER");
    const isSuper = roles.includes("ADMIN");
    const isStaffDispatcher = !isSuper && roles.includes("SUB_ADMIN") &&
      (await effectivePermissions(uid)).includes("bookings.assign");
    if (!isOwner && !isAssignedPro && !isSuper && !isStaffDispatcher) {
      return res.status(403).json({ error: "Forbidden for your role" });
    }
    const byRole = isOwner ? "customer" : isAssignedPro ? "worker" : "admin";
    const dup = await query(`SELECT id FROM reschedule_requests WHERE booking_id = $1 AND status = 'pending'`, [b.id]);
    if ((dup.rowCount ?? 0) > 0) {
      return res.status(409).json({ error: "A request is already waiting for admin review" });
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const ins = await client.query<{ id: string }>(
        `INSERT INTO reschedule_requests(booking_id, requested_by, requested_role, proposed_slot, reason)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [b.id, uid, byRole, f.proposedSlot, f.reason]);
      await client.query(
        `INSERT INTO booking_events(booking_id, status, by_role, by_user_id, note) VALUES ($1, $2, $3, $4, $5)`,
        [b.id, b.status, byRole, uid, `Reschedule requested`]);
      const title = "Reschedule requested";
      const body = `A new time was proposed for booking ${b.id.slice(0, 8)} — review it in dispatch.`;
      if (byRole === "worker") {
        // Pro asks → admins review, customer is told a request is in flight.
        await client.query(
          `INSERT INTO notifications(user_id, title, body, link)
           SELECT u.id, 'Reschedule requested', 'Your pro proposed a new time — the admin confirms it shortly.', $2
           FROM users u WHERE u.id = $1`, [b.customer_id, `/track/${b.id}`]);
        await client.query(
          `INSERT INTO notifications(user_id, title, body, link)
           SELECT u.id, $1, $2, $3 FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id
           WHERE r.name = 'ADMIN' AND u.is_active = true
           UNION
           SELECT up.user_id, $1, $2, $3 FROM user_permissions up JOIN permissions p ON p.id = up.permission_id
           JOIN users u ON u.id = up.user_id WHERE p.name = 'bookings.assign' AND u.is_active = true`,
          [title, body, "/admin"]);
      } else {
        // Customer (or admin on their behalf) asks → assigned pro + admins.
        if (b.worker_id) await notify(client, b.worker_id, title, "The customer proposed a new time — the admin confirms it shortly.", "/worker");
        await client.query(
          `INSERT INTO notifications(user_id, title, body, link)
           SELECT u.id, $1, $2, $3 FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id
           WHERE r.name = 'ADMIN' AND u.is_active = true
           UNION
           SELECT up.user_id, $1, $2, $3 FROM user_permissions up JOIN permissions p ON p.id = up.permission_id
           JOIN users u ON u.id = up.user_id WHERE p.name = 'bookings.assign' AND u.is_active = true`,
          [title, body, "/admin"]);
      }
      await client.query("COMMIT");
      void pushToStaff("bookings.assign", { title, body, url: "/admin" });
      if (byRole === "worker") {
        void pushToUser(b.customer_id, { title: "Reschedule requested", body: "Your pro proposed a new time — the admin confirms it shortly.", url: `/track/${b.id}` });
      } else if (b.worker_id) {
        void pushToUser(b.worker_id, { title, body: "The customer proposed a new time — the admin confirms it shortly.", url: "/worker" });
      }
      return res.status(201).json({ ok: true, id: ins.rows[0].id });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }),
);

/** Parties to a booking (plus dispatch staff) see its reschedule requests. */
router.get("/bookings/:id/reschedule-requests", requireAuth, ah(async (req, res) => {
  const key = bookingKey(req.params.id);
  if (!key) return res.status(400).json({ error: "Invalid request" });
  const r = await query<{ id: string; customer_id: string; worker_id: string | null }>(
    `SELECT id, customer_id, worker_id FROM bookings WHERE ${key.column} = $1`, [key.value]);
  if (r.rowCount === 0) return res.status(404).json({ error: "Not found" });
  const b = r.rows[0];
  const roles = req.user!.roles;
  const uid = req.user!.id;
  const party = b.customer_id === uid || b.worker_id === uid || roles.includes("ADMIN") ||
    (roles.includes("SUB_ADMIN") && (await effectivePermissions(uid)).includes("bookings.view"));
  if (!party) return res.status(404).json({ error: "Not found" });
  const list = await query(
    `SELECT rr.*, u.name AS requested_by_name FROM reschedule_requests rr
     LEFT JOIN users u ON u.id = rr.requested_by
     WHERE rr.booking_id = $1 ORDER BY rr.created_at DESC`, [b.id]);
  return res.json({ requests: list.rows });
}));

/**
 * Pros eligible for a booking: verified + active + skilled in its service.
 * Powers the dispatch dropdown so admins only ever pick someone assignable.
 */
router.get(
  "/bookings/:id/eligible-workers",
  requireAuth,
  requireRole("ADMIN", "SUB_ADMIN"),
  requireAnyPermission("bookings.assign", "bookings.view"),
  ah(async (req, res) => {
    const bookingId = await resolveBookingId({ query }, req.params.id);
    if (!bookingId) return res.status(404).json({ error: "Not found" });
    const b = await query<{ service_id: string; service_name: string; status: string }>(
      `SELECT b.service_id, b.status, s.name AS service_name FROM bookings b
       LEFT JOIN services s ON s.id = b.service_id WHERE b.id = $1`, [bookingId]);
    if (b.rowCount === 0) return res.status(404).json({ error: "Not found" });
    if (["completed", "cancelled", "disputed", "awaiting-confirmation"].includes(b.rows[0].status)) {
      return res.status(409).json({ error: `Nobody is eligible while ${b.rows[0].status}` });
    }
    const r = await query(
      `SELECT u.id, u.name,
              (SELECT COUNT(*)::int FROM bookings WHERE worker_id = u.id AND status NOT IN ('completed', 'cancelled')) AS active_jobs
       FROM users u JOIN worker_profiles wp ON wp.user_id = u.id
       JOIN worker_services ws ON ws.worker_user_id = u.id
       WHERE u.is_active = true AND wp.verification_state = 'verified'
         AND wp.is_active = true AND ws.service_id = $1
       ORDER BY active_jobs, u.name`,
      [b.rows[0].service_id]);
    return res.json({ service: b.rows[0].service_name, workers: r.rows });
  }),
);

/**
 * Explicit assign / reassign. Validates eligibility, records the
 * assignment row, notifies the pro, and audit-logs the reason.
 */
router.post(
  "/bookings/:id/assign",
  requireAuth,
  requireRole("ADMIN", "SUB_ADMIN"),
  requireAnyPermission("bookings.assign", "worker.assign"),
  validate(z.object({
    workerId: z.string().uuid(),
    reason: z.string().trim().max(300).default(""),
  })),
  ah(async (req, res) => {
    const f = req.body as { workerId: string; reason: string };
    const key = bookingKey(req.params.id);
    if (!key) return res.status(400).json({ error: "Invalid request" });
    const b = await query<{ id: string; service_id: string; worker_id: string | null; status: string }>(
      `SELECT id, service_id, worker_id, status FROM bookings WHERE ${key.column} = $1`, [key.value]);
    if (b.rowCount === 0) return res.status(404).json({ error: "Not found" });
    const booking = b.rows[0];
    if (["completed", "cancelled", "disputed", "awaiting-confirmation"].includes(booking.status)) {
      return res.status(409).json({ error: `Cannot assign while ${booking.status}` });
    }
    const w = await query(
      `SELECT u.id FROM users u JOIN worker_profiles wp ON wp.user_id = u.id
       JOIN worker_services ws ON ws.worker_user_id = u.id
       WHERE u.id = $1 AND u.is_active = true AND wp.verification_state = 'verified'
         AND wp.is_active = true AND ws.service_id = $2`,
      [f.workerId, booking.service_id]);
    if (w.rowCount === 0) return res.status(400).json({ error: "Worker not eligible for this service" });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      // Dispatch advances a fresh booking: assigning a pending job moves it
      // to awaiting-worker in the same transaction, so the pro's portal
      // immediately offers Confirm instead of a dead-end with no actions.
      // Reassignments never regress an already-moving job.
      const advanced = booking.status === "pending";
      const nextStatus = advanced ? "awaiting-worker" : booking.status;
      await client.query(
        `UPDATE bookings SET worker_id = $1, status = $2, updated_at = now() WHERE id = $3`,
        [f.workerId, nextStatus, booking.id]);
      await client.query(
        `INSERT INTO assignments(booking_id, worker_user_id, assigned_by, reason) VALUES ($1, $2, $3, $4)`,
        [booking.id, f.workerId, req.user!.id, f.reason || (booking.worker_id ? "reassignment" : "assignment")]);
      await client.query(
        `INSERT INTO booking_events(booking_id, status, by_role, by_user_id, note)
         VALUES ($1, $2, 'admin', $3, $4)`,
        [booking.id, nextStatus, req.user!.id,
          `Assigned to pro${booking.worker_id ? " (reassigned)" : ""}${advanced ? " — opened for confirmation" : ""}`]);
      await notify(client, f.workerId, "New assignment", "A booking was assigned to you.", "/worker");
      if (booking.worker_id && booking.worker_id !== f.workerId) {
        await notify(client, booking.worker_id, "Assignment changed", "A booking was reassigned away from you.", "/worker");
      }
      const cust = await client.query<{ customer_id: string }>(
        `SELECT customer_id FROM bookings WHERE id = $1`, [booking.id]);
      const customerId = (cust.rowCount ?? 0) > 0 ? cust.rows[0].customer_id : null;
      if (customerId) {
        await notify(client, customerId, "Pro assigned",
          `A verified pro was assigned to your booking — they confirm shortly.`, `/track/${booking.id}`);
      }
      await client.query("COMMIT");
      try {
        const { audit } = await import("../services/notify.js");
        await audit(req.user!.id, "ADMIN", "booking-assign", `${booking.id} -> ${f.workerId}: ${f.reason}`);
      } catch {
        /* best-effort: the assignment already committed */
      }
      void pushToUser(f.workerId, {
        title: "New assignment",
        body: "A Damak booking was assigned to you — open your jobs.",
        url: "/worker",
      });
      if (customerId) {
        void pushToUser(customerId, {
          title: "Pro assigned",
          body: "A verified pro was assigned — track confirmation live.",
          url: `/track/${booking.id}`,
        });
      }
      return res.json({ ok: true, reassigned: Boolean(booking.worker_id), advanced });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }),
);

const transitionSchema = z.object({
  to: z.enum(["awaiting-worker", "confirmed", "en-route", "in-progress",
    "awaiting-confirmation", "completed", "cancelled", "disputed"]),
  note: z.string().max(500).default(""),
  finalPaisa: z.number().int().min(0).optional(),
  workerId: z.string().uuid().optional(),
});

/**
 * Role-aware state machine. Completion normally requires the OTP endpoint;
 * direct `completed` here is only the dispute-exception path (customer/admin).
 */
router.post("/bookings/:id/transition", requireAuth, validate(transitionSchema), ah(async (req, res) => {
  const f = req.body as z.infer<typeof transitionSchema>;
  const to = f.to as BookingStatus;
  const roles = req.user!.roles;
  const uid = req.user!.id;
  const isSuper = roles.includes("ADMIN");
  const isStaffDispatcher = !isSuper && roles.includes("SUB_ADMIN") &&
    (await effectivePermissions(uid)).includes("bookings.assign");
  const isAdmin = isSuper || isStaffDispatcher;
  const key = bookingKey(req.params.id);
  if (!key) return res.status(400).json({ error: "Invalid request" });
  const r = await query<{
    id: string; status: string; customer_id: string; worker_id: string | null;
    service_id: string; estimate_paisa: string; discount_paisa: string; commission_bps: number;
  }>(`SELECT * FROM bookings WHERE ${key.column} = $1`, [key.value]);
  if (r.rowCount === 0) return res.status(404).json({ error: "Not found" });
  const b = r.rows[0];
  const from = b.status as BookingStatus;
  if (!canTransition(from, to)) return res.status(409).json({ error: `Cannot move from ${from} to ${to}` });

  if (to === "completed") {
    const isCustomer = b.customer_id === uid;
    if (!(from === "disputed" && (isCustomer || isAdmin))) {
      return res.status(400).json({ error: "Complete with the OTP code sent to the customer." });
    }
  }

  const isCustomer = b.customer_id === uid;
  const isWorker = b.worker_id === uid && roles.includes("WORKER");
  let byRole = "admin";
  if (!isAdmin) {
    if (isCustomer && ["cancelled", "disputed"].includes(to)) byRole = "customer";
    else if (isWorker && ["confirmed", "en-route", "in-progress", "awaiting-confirmation"].includes(to)) byRole = "worker";
    else if (roles.includes("WORKER") && !b.worker_id && from === "awaiting-worker" && to === "confirmed") byRole = "worker";
    else return res.status(403).json({ error: "Forbidden for your role" });
  }
  if (to === "completed" && from === "disputed" && !(isCustomer || isAdmin)) {
    return res.status(403).json({ error: "Forbidden for your role" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (f.workerId) {
      if (!isAdmin) {
        await client.query("ROLLBACK");
        return res.status(403).json({ error: "Only admins assign workers" });
      }
      const w = await client.query(
        `SELECT u.id FROM users u JOIN worker_profiles wp ON wp.user_id = u.id
         JOIN worker_services ws ON ws.worker_user_id = u.id
         WHERE u.id = $1 AND u.is_active = true AND wp.verification_state = 'verified'
           AND wp.is_active = true AND ws.service_id = $2`,
        [f.workerId, b.service_id]);
      if (w.rowCount === 0) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Worker not eligible for this service" });
      }
      await client.query(`UPDATE bookings SET worker_id = $1 WHERE id = $2`, [f.workerId, b.id]);
      await client.query(
        `INSERT INTO assignments(booking_id, worker_user_id, assigned_by, reason) VALUES ($1, $2, $3, $4)`,
        [b.id, f.workerId, uid, f.note || "admin assignment"]);
      await notify(client, f.workerId, "New assignment", "A booking was assigned to you.", "/worker");
    } else if (byRole === "worker" && !b.worker_id && to === "confirmed") {
      // Self-accept enforces the same eligibility as admin assignment.
      const elig = await client.query(
        `SELECT u.id FROM users u JOIN worker_profiles wp ON wp.user_id = u.id
         JOIN worker_services ws ON ws.worker_user_id = u.id
         WHERE u.id = $1 AND u.is_active = true AND wp.verification_state = 'verified'
           AND wp.is_active = true AND ws.service_id = $2`,
        [uid, b.service_id]);
      if (elig.rowCount === 0) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "This service is not in your skills — ask admin for assignment" });
      }
      await client.query(`UPDATE bookings SET worker_id = $1 WHERE id = $2`, [uid, b.id]);
      await client.query(
        `INSERT INTO assignments(booking_id, worker_user_id, assigned_by, reason) VALUES ($1, $2, $2, 'self-accept')`,
        [b.id, uid]);
    }
    const estimate = Number(b.estimate_paisa);
    const owed = Math.max(0, estimate - Number(b.discount_paisa ?? 0));
    // Direct completion is the dispute-exception path: cap the payout at 2x
    // the estimate and audit it — nobody sets arbitrary money silently.
    const requested = f.finalPaisa ?? owed;
    if (requested < 0 || requested > Math.max(estimate * 2, 10000)) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: `Final amount must be within Rs 0 – Rs ${((Math.max(estimate * 2, 10000)) / 100).toFixed(0)}` });
    }
    const finalPaisa = requested;
    if (to === "completed") {
      await client.query(
        `UPDATE bookings SET status = $1, updated_at = now(), final_paisa = $2, payment_status = 'paid' WHERE id = $3`,
        [to, finalPaisa, b.id]);
    } else {
      await client.query(`UPDATE bookings SET status = $1, updated_at = now() WHERE id = $2`, [to, b.id]);
    }
    await client.query(
      `INSERT INTO booking_events(booking_id, status, by_role, by_user_id, note) VALUES ($1, $2, $3, $4, $5)`,
      [b.id, to, byRole, uid, f.note]);
    if (to === "cancelled") {
      // Return checkout-redeemed points: cancelling must not eat them.
      // Reason-scoped guard so refunds (different reason) still reverse earn.
      const used = await client.query<{ points: number }>(
        `SELECT points FROM reward_ledger WHERE ref_booking_id = $1 AND kind = 'redeem'`, [b.id]);
      if ((used.rowCount ?? 0) > 0) {
        const back = await client.query(
          `SELECT 1 FROM reward_ledger WHERE ref_booking_id = $1 AND reason LIKE 'Cancelled%'`, [b.id]);
        if ((back.rowCount ?? 0) === 0) {
          await client.query(
            `INSERT INTO reward_ledger(user_id, points, kind, reason, ref_booking_id)
             VALUES ($1, $2, 'reverse', 'Cancelled booking — points returned', $3)`,
            [b.customer_id, -Number(used.rows[0].points), b.id]);
        }
      }
    }
    if (to === "completed") {
      const commission = calcCommission(finalPaisa, b.commission_bps);
      await client.query(
        `INSERT INTO commission_ledger(booking_id, total_paisa, commission_paisa, worker_paisa, rate_bps)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (booking_id) DO NOTHING`,
        [b.id, finalPaisa, commission, finalPaisa - commission, b.commission_bps]);
      await client.query(
        `UPDATE payments SET status = 'verified', verified_at = COALESCE(verified_at, now())
         WHERE booking_id = $1 AND provider <> 'cash' AND status = 'pending'`, [b.id]);
      const rules = await client.query<{ value: Record<string, number> }>(`SELECT value FROM settings WHERE id = 'platform'`);
      const per100 = rules.rows[0]?.value.rewardPerNpr100 ?? 1;
      const mileEvery = rules.rows[0]?.value.milestoneBookings ?? 5;
      const mileBonus = rules.rows[0]?.value.milestoneBonus ?? 100;
      const pts = earnPoints(finalPaisa, per100);
      if (pts > 0) {
        await client.query(
          `INSERT INTO reward_ledger(user_id, points, kind, reason, ref_booking_id)
           VALUES ($1, $2, 'earn', 'Booking completed', $3) ON CONFLICT DO NOTHING`,
          [b.customer_id, pts, b.id]);
      }
      const done = await client.query<{ n: number }>(
        `SELECT COUNT(*)::int AS n FROM bookings WHERE customer_id = $1 AND status = 'completed'`, [b.customer_id]);
      if (mileEvery > 0 && done.rows[0].n > 0 && done.rows[0].n % mileEvery === 0) {
        await client.query(
          `INSERT INTO reward_ledger(user_id, points, kind, reason, ref_booking_id)
           VALUES ($1, $2, 'bonus', 'Milestone bonus', $3) ON CONFLICT DO NOTHING`,
          [b.customer_id, mileBonus, b.id]);
      }
      await maybeRewardReferral(client, b.customer_id);
      await notify(client, b.customer_id, "Job completed", "Your booking is complete — please rate the job.", `/track/${b.id}`);
      if (b.worker_id) await notify(client, b.worker_id, "Job completed", "Booking marked complete. Earnings updated.", "/worker");
    }
    if (to === "awaiting-worker" && !f.workerId) {
      await client.query(
        `INSERT INTO notifications(user_id, title, body, link)
         SELECT u.id, 'New booking needs a pro', 'An unassigned booking is waiting.', '/admin'
         FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id
         WHERE r.name = 'ADMIN' AND u.is_active = true
         UNION
         SELECT up.user_id, 'New booking needs a pro', 'An unassigned booking is waiting.', '/admin'
         FROM user_permissions up JOIN permissions p ON p.id = up.permission_id
         JOIN users u ON u.id = up.user_id
         WHERE p.name = 'bookings.assign' AND u.is_active = true`,
      );
    }
    await client.query("COMMIT");
    try {
      if (isAdmin) {
        const { audit } = await import("../services/notify.js");
        await audit(uid, "ADMIN", "booking-transition", `${b.id} ${from} -> ${to}: ${f.note || "no note"}`);
      }
    } catch {
      /* best-effort: the transition already committed */
    }
    // Push the counterpart (in-app rows were written above). Fire-and-forget.
    if (to === "awaiting-worker" && !f.workerId) {
      void pushToStaff("bookings.assign", { title: "Dispatch needed", body: "An unassigned booking is waiting.", url: "/admin" });
    } else if (to === "confirmed" && byRole === "worker") {
      void pushToUser(b.customer_id, { title: "Pro confirmed", body: "Your pro accepted the job — track it live.", url: `/track/${b.id}` });
    } else if (to === "en-route") {
      void pushToUser(b.customer_id, { title: "Pro is on the way", body: "Your pro marked en route.", url: `/track/${b.id}` });
    } else if (to === "cancelled") {
      if (byRole === "customer" && b.worker_id) {
        void pushToUser(b.worker_id, { title: "Booking cancelled", body: "The customer cancelled a booking.", url: "/worker" });
      } else if (b.worker_id) {
        void pushToUser(b.worker_id, { title: "Booking cancelled", body: "A booking was cancelled.", url: "/worker" });
      }
      void pushToUser(b.customer_id, { title: "Booking cancelled", body: "Your booking was cancelled.", url: `/track/${b.id}` });
    } else if (to === "disputed") {
      if (b.worker_id) void pushToUser(b.worker_id, { title: "Dispute raised", body: "A customer flagged an issue — support will review.", url: "/worker" });
    } else if (to === "completed") {
      if (b.worker_id) void pushToUser(b.worker_id, { title: "Job completed", body: "Booking marked complete. Earnings updated.", url: "/worker" });
    }
    return res.json({ ok: true, from, to });
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}));

export default router;
