-- Audit hardening (additive only; no existing migration is touched).
-- Money stays integer paisa; financial tables become append-only in the DB.
-- Partial unique indexes and CHECK constraints are DB-level only: Prisma
-- schema cannot express them, and a future `prisma migrate dev` must be
-- reviewed so it does not drop them.

-- 1. Column additions -------------------------------------------------------
ALTER TABLE "users" ADD COLUMN "mfaPendingSecret" TEXT;
ALTER TABLE "users" ADD COLUMN "mfaPendingExpiresAt" TIMESTAMP(3);
ALTER TABLE "users" ADD COLUMN "mfaLastTotpStep" INTEGER;

ALTER TABLE "commission_ledger" ADD COLUMN "settlementKind" TEXT;

ALTER TABLE "refunds" ADD COLUMN "idempotencyKey" TEXT;
ALTER TABLE "refunds" ADD COLUMN "providerRef" TEXT;

ALTER TABLE "settlements" ADD COLUMN "idempotencyKey" TEXT;

ALTER TABLE "payments" ADD COLUMN "providerEventId" TEXT;

ALTER TABLE "booking_photos" ADD COLUMN "confirmedAt" TIMESTAMP(3);

-- "uploadedAt" already exists on worker_documents (20261202040631_worker).
ALTER TABLE "worker_documents" ADD COLUMN "contentHash" TEXT;

ALTER TABLE "support_messages" ADD COLUMN "externalId" TEXT;

ALTER TABLE "categories" ADD COLUMN "summaryNe" TEXT;

ALTER TABLE "services" ADD COLUMN "summaryNe" TEXT;
ALTER TABLE "services" ADD COLUMN "descriptionNe" TEXT;
ALTER TABLE "services" ADD COLUMN "inclusionsNe" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "services" ADD COLUMN "exclusionsNe" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "services" ADD COLUMN "requiredItemsNe" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "reward_ledger" ADD COLUMN "dedupeKey" TEXT;

CREATE UNIQUE INDEX "refunds_idempotencyKey_key" ON "refunds"("idempotencyKey");
CREATE UNIQUE INDEX "settlements_idempotencyKey_key" ON "settlements"("idempotencyKey");
CREATE UNIQUE INDEX "payments_providerEventId_key" ON "payments"("providerEventId");
CREATE UNIQUE INDEX "support_messages_externalId_key" ON "support_messages"("externalId");
CREATE UNIQUE INDEX "reward_ledger_dedupeKey_key" ON "reward_ledger"("dedupeKey");

-- 2. settlementKind backfill -------------------------------------------------
-- Exact for settled rows: the settlement that claimed the ledger row.
UPDATE "commission_ledger" l
SET "settlementKind" = s."kind"::text
FROM "settlement_lines" sl
JOIN "settlements" s ON s."id" = sl."settlementId"
WHERE sl."ledgerId" = l."id" AND l."settlementKind" IS NULL;

-- Remaining (open) rows: the settlement flows in admin/finance.ts are the
-- only writers, and they split exactly on company billing mode
-- (MONTHLY -> PAYOUT company payout, otherwise COLLECTION). This is an
-- inference from the current flows, not per-row history.
UPDATE "commission_ledger" l
SET "settlementKind" = CASE
  WHEN c."billingMode"::text = 'MONTHLY' THEN 'PAYOUT'
  ELSE 'COLLECTION'
END
FROM "bookings" b
LEFT JOIN "companies" c ON c."id" = b."companyId"
WHERE b."id" = l."bookingId" AND l."settlementKind" IS NULL;

-- 3. WorkerProfile defaults ---------------------------------------------------
-- Evidence: the only app create (onboarding acceptInvite) sets
-- verificationState=AWAITING_DOCUMENTS and isActive=false explicitly, and
-- reviewWorker(approve) sets isActive=true. The seed sets both explicitly.
-- So a bare create defaulting to VERIFIED/active was only reachable by bug.
ALTER TABLE "worker_profiles" ALTER COLUMN "verificationState" SET DEFAULT 'AWAITING_DOCUMENTS';
ALTER TABLE "worker_profiles" ALTER COLUMN "isActive" SET DEFAULT false;

-- 4. NOT NULL list columns (schema has them required; old DB columns lied) -----
UPDATE "services" SET "inclusions" = ARRAY[]::TEXT[] WHERE "inclusions" IS NULL;
UPDATE "services" SET "exclusions" = ARRAY[]::TEXT[] WHERE "exclusions" IS NULL;
UPDATE "services" SET "requiredItems" = ARRAY[]::TEXT[] WHERE "requiredItems" IS NULL;
ALTER TABLE "services" ALTER COLUMN "inclusions" SET NOT NULL;
ALTER TABLE "services" ALTER COLUMN "inclusions" SET DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "services" ALTER COLUMN "exclusions" SET NOT NULL;
ALTER TABLE "services" ALTER COLUMN "exclusions" SET DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "services" ALTER COLUMN "requiredItems" SET NOT NULL;
ALTER TABLE "services" ALTER COLUMN "requiredItems" SET DEFAULT ARRAY[]::TEXT[];

UPDATE "quote_requests" SET "photos" = ARRAY[]::TEXT[] WHERE "photos" IS NULL;
ALTER TABLE "quote_requests" ALTER COLUMN "photos" SET NOT NULL;
ALTER TABLE "quote_requests" ALTER COLUMN "photos" SET DEFAULT ARRAY[]::TEXT[];

-- 5. CHECK constraints ---------------------------------------------------------
-- NOTE: commission_adjustments.amountPaisa is negative by design (it is a
-- reversal), so it intentionally has no >= 0 check.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_estimate_check" CHECK ("estimatePaisa" >= 0);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_final_check" CHECK ("finalPaisa" IS NULL OR "finalPaisa" >= 0);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_discount_check" CHECK ("discountPaisa" >= 0 AND "discountPaisa" <= "estimatePaisa");
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_surcharge_check" CHECK ("surchargePaisa" >= 0);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_ward_check" CHECK ("ward" BETWEEN 1 AND 10);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_slot_check" CHECK ("slotEnd" > "slotStart");
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_commissionBps_check" CHECK ("commissionBps" BETWEEN 0 AND 10000);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_paymentMethod_check" CHECK ("paymentMethod" IN ('CASH', 'ESEWA', 'KHALTI'));
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_paymentStatus_check" CHECK ("paymentStatus" IN ('UNPAID', 'PENDING_VERIFICATION', 'PAID', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED'));

ALTER TABLE "addresses" ADD CONSTRAINT "addresses_ward_check" CHECK ("ward" BETWEEN 1 AND 10);

ALTER TABLE "services" ADD CONSTRAINT "services_basePrice_check" CHECK ("basePricePaisa" >= 0);
ALTER TABLE "services" ADD CONSTRAINT "services_duration_check" CHECK ("durationMinutes" > 0);

ALTER TABLE "categories" ADD CONSTRAINT "categories_commissionBps_check" CHECK ("commissionBps" IS NULL OR "commissionBps" BETWEEN 0 AND 10000);

ALTER TABLE "commission_ledger" ADD CONSTRAINT "commission_ledger_amounts_check" CHECK ("grossPaisa" >= 0 AND "commissionPaisa" >= 0 AND "commissionPaisa" <= "grossPaisa");
ALTER TABLE "commission_ledger" ADD CONSTRAINT "commission_ledger_settlementKind_check" CHECK ("settlementKind" IS NULL OR "settlementKind" IN ('PAYOUT', 'COLLECTION'));

ALTER TABLE "settlements" ADD CONSTRAINT "settlements_amount_check" CHECK ("amountPaisa" >= 0);
ALTER TABLE "settlement_lines" ADD CONSTRAINT "settlement_lines_amount_check" CHECK ("amountPaisa" >= 0);

ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_check" CHECK ("amountPaisa" >= 0);
ALTER TABLE "payments" ADD CONSTRAINT "payments_method_check" CHECK ("method" IN ('ESEWA', 'KHALTI', 'COMPANY_INVOICE'));
ALTER TABLE "payments" ADD CONSTRAINT "payments_status_check" CHECK ("status" IN ('UNPAID', 'PENDING_VERIFICATION', 'PAID', 'FAILED', 'PARTIALLY_REFUNDED', 'REFUNDED'));

ALTER TABLE "refunds" ADD CONSTRAINT "refunds_amounts_check" CHECK ("amountPaisa" >= 0 AND "commissionAdjustmentPaisa" >= 0);

ALTER TABLE "booking_parts" ADD CONSTRAINT "booking_parts_amount_check" CHECK ("amountPaisa" >= 0);

ALTER TABLE "company_invoices" ADD CONSTRAINT "company_invoices_total_check" CHECK ("totalPaisa" >= 0);
ALTER TABLE "company_invoices" ADD CONSTRAINT "company_invoices_period_check" CHECK ("periodEnd" > "periodStart");
ALTER TABLE "company_invoice_lines" ADD CONSTRAINT "company_invoice_lines_amount_check" CHECK ("amountPaisa" >= 0);
ALTER TABLE "companies" ADD CONSTRAINT "companies_paymentTerm_check" CHECK ("paymentTermDays" >= 0);

ALTER TABLE "coupons" ADD CONSTRAINT "coupons_amount_check" CHECK ("amountPaisa" >= 0 AND "maxUses" >= 0);
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_amount_check" CHECK ("amountPaisa" >= 0);

ALTER TABLE "quote_proposals" ADD CONSTRAINT "quote_proposals_price_check" CHECK ("pricePaisa" >= 0);
ALTER TABLE "quote_requests" ADD CONSTRAINT "quote_requests_ward_check" CHECK ("ward" BETWEEN 1 AND 10);
ALTER TABLE "quote_requests" ADD CONSTRAINT "quote_requests_slot_check" CHECK ("slotEnd" > "slotStart");
ALTER TABLE "reschedule_requests" ADD CONSTRAINT "reschedule_requests_slot_check" CHECK ("slotEnd" > "slotStart");

ALTER TABLE "reviews" ADD CONSTRAINT "reviews_rating_check" CHECK ("rating" BETWEEN 1 AND 5);

ALTER TABLE "worker_profiles" ADD CONSTRAINT "worker_profiles_counts_check" CHECK ("ratingCount" >= 0 AND "completedJobs" >= 0 AND "dailyCap" >= 0);
ALTER TABLE "worker_profiles" ADD CONSTRAINT "worker_profiles_ratingAvg_check" CHECK ("ratingAvg" IS NULL OR "ratingAvg" BETWEEN 0 AND 5);

ALTER TABLE "worker_availability" ADD CONSTRAINT "worker_availability_weekday_check" CHECK ("weekday" BETWEEN 0 AND 6);
ALTER TABLE "worker_availability" ADD CONSTRAINT "worker_availability_minutes_check" CHECK ("startMinute" >= 0 AND "startMinute" <= 1440 AND "endMinute" >= 0 AND "endMinute" <= 1440 AND "endMinute" > "startMinute");

ALTER TABLE "booking_series" ADD CONSTRAINT "booking_series_weekday_check" CHECK ("weekday" BETWEEN 0 AND 6);
ALTER TABLE "booking_series" ADD CONSTRAINT "booking_series_startMinute_check" CHECK ("startMinute" >= 0 AND "startMinute" <= 1440);
ALTER TABLE "booking_series" ADD CONSTRAINT "booking_series_interval_check" CHECK ("intervalWeeks" IN (1, 2, 4));

ALTER TABLE "worker_documents" ADD CONSTRAINT "worker_documents_size_check" CHECK ("sizeBytes" >= 0);
ALTER TABLE "review_photos" ADD CONSTRAINT "review_photos_size_check" CHECK ("sizeBytes" >= 0);

ALTER TABLE "analytics_daily" ADD CONSTRAINT "analytics_daily_count_check" CHECK ("count" >= 0);
ALTER TABLE "analytics_daily" ADD CONSTRAINT "analytics_daily_day_check" CHECK ("day" ~ '^\d{4}-\d{2}-\d{2}$');

ALTER TABLE "notifications" ADD CONSTRAINT "notifications_type_check" CHECK ("type" IN (
  'anniversary', 'booking_expired', 'booking_message', 'booking_requested',
  'broadcast', 'company_request', 'completed', 'completion_code',
  'draft_nudge', 'en_route', 'escalated', 'job_offered', 'milestone',
  'office_dispatch', 'part_decided', 'part_requested', 'payment_received',
  'quote_update', 'refund_recorded', 'reschedule_requested',
  'review_received', 'review_request', 'series_ended', 'sla_breach',
  'support_reply', 'worker_assigned', 'worker_suspended'
));

ALTER TABLE "outbox" ADD CONSTRAINT "outbox_channel_check" CHECK ("channel" IN ('SMS', 'EMAIL', 'WHATSAPP'));
ALTER TABLE "outbox" ADD CONSTRAINT "outbox_status_check" CHECK ("status" IN ('PENDING', 'SENDING', 'SENT', 'FAILED'));
ALTER TABLE "outbox" ADD CONSTRAINT "outbox_attempts_check" CHECK ("attempts" >= 0);

ALTER TABLE "otp_codes" ADD CONSTRAINT "otp_codes_attempts_check" CHECK ("attempts" >= 0 AND "maxAttempts" >= 0);
ALTER TABLE "referral_codes" ADD CONSTRAINT "referral_codes_maxUses_check" CHECK ("maxUses" >= 0);
ALTER TABLE "referral_uses" ADD CONSTRAINT "referral_uses_bonus_check" CHECK ("bonusPoints" >= 0);

-- REVERSE can be positive (returning a REDEEM) or negative (reversing an
-- EARN), so only the other kinds get a sign rule.
ALTER TABLE "reward_ledger" ADD CONSTRAINT "reward_ledger_points_sign_check" CHECK (
  ("kind"::text IN ('EARN', 'BONUS') AND "points" >= 0)
  OR ("kind"::text = 'REDEEM' AND "points" <= 0)
  OR "kind"::text = 'REVERSE'
);

-- 6. Partial unique indexes + swapped uniques ----------------------------------
CREATE UNIQUE INDEX "payments_paid_booking_unique" ON "payments"("bookingId") WHERE "status" = 'PAID';
CREATE UNIQUE INDEX "booking_offers_accepted_booking_unique" ON "booking_offers"("bookingId") WHERE "status" = 'ACCEPTED';
CREATE UNIQUE INDEX "quote_proposals_accepted_request_unique" ON "quote_proposals"("quoteRequestId") WHERE "status" = 'ACCEPTED';
CREATE UNIQUE INDEX "reschedule_requests_pending_booking_unique" ON "reschedule_requests"("bookingId") WHERE "status" = 'PENDING';
CREATE UNIQUE INDEX "addresses_one_default_per_user" ON "addresses"("userId") WHERE "isDefault" = true;
CREATE UNIQUE INDEX "booking_series_one_active" ON "booking_series"("customerId", "serviceId", "addressId", "weekday", "startMinute", "intervalWeeks") WHERE "status" = 'ACTIVE';
CREATE UNIQUE INDEX "company_invoices_one_open_period" ON "company_invoices"("companyId", "periodStart", "periodEnd") WHERE "status" <> 'VOID';
CREATE UNIQUE INDEX "analytics_daily_day_name_global" ON "analytics_daily"("day", "name") WHERE "serviceId" IS NULL;
CREATE UNIQUE INDEX "notifications_review_request_unique" ON "notifications"("userId", "bookingId", "type") WHERE "type" = 'review_request';

-- Idempotency keys are per-user now, not global (same key across users is fine).
DROP INDEX IF EXISTS "idempotency_keys_key_key";
CREATE UNIQUE INDEX "idempotency_keys_userId_key_key" ON "idempotency_keys"("userId", "key");

-- One redemption of a given coupon per user (the old index was non-unique).
DROP INDEX IF EXISTS "coupon_redemptions_userId_couponId_idx";
CREATE UNIQUE INDEX "coupon_redemptions_couponId_userId_key" ON "coupon_redemptions"("couponId", "userId");

-- 7. FK indexes (mirror @@index in schema.prisma) --------------------------------
CREATE INDEX IF NOT EXISTS "sessions_expiresAt_idx" ON "sessions"("expiresAt");
CREATE INDEX IF NOT EXISTS "otp_codes_userId_idx" ON "otp_codes"("userId");
CREATE INDEX IF NOT EXISTS "otp_codes_expiresAt_idx" ON "otp_codes"("expiresAt");
CREATE INDEX IF NOT EXISTS "worker_profiles_verifiedByUserId_idx" ON "worker_profiles"("verifiedByUserId");
CREATE INDEX IF NOT EXISTS "worker_documents_uploadedByUserId_idx" ON "worker_documents"("uploadedByUserId");
CREATE INDEX IF NOT EXISTS "worker_documents_verifiedByUserId_idx" ON "worker_documents"("verifiedByUserId");
CREATE INDEX IF NOT EXISTS "worker_invites_categoryId_idx" ON "worker_invites"("categoryId");
CREATE INDEX IF NOT EXISTS "worker_invites_workerId_idx" ON "worker_invites"("workerId");
CREATE INDEX IF NOT EXISTS "worker_invites_createdByUserId_idx" ON "worker_invites"("createdByUserId");
CREATE INDEX IF NOT EXISTS "worker_invites_expiresAt_idx" ON "worker_invites"("expiresAt");
CREATE INDEX IF NOT EXISTS "commission_ledger_isSettled_createdAt_idx" ON "commission_ledger"("isSettled", "createdAt");
CREATE INDEX IF NOT EXISTS "settlements_createdByUserId_idx" ON "settlements"("createdByUserId");
CREATE INDEX IF NOT EXISTS "support_tickets_customerId_idx" ON "support_tickets"("customerId");
CREATE INDEX IF NOT EXISTS "support_tickets_bookingId_idx" ON "support_tickets"("bookingId");
CREATE INDEX IF NOT EXISTS "support_messages_authorUserId_idx" ON "support_messages"("authorUserId");
CREATE INDEX IF NOT EXISTS "audit_log_actorUserId_idx" ON "audit_log"("actorUserId");
CREATE INDEX IF NOT EXISTS "bookings_serviceId_idx" ON "bookings"("serviceId");
CREATE INDEX IF NOT EXISTS "bookings_addressId_idx" ON "bookings"("addressId");
CREATE INDEX IF NOT EXISTS "bookings_seriesId_idx" ON "bookings"("seriesId");
CREATE INDEX IF NOT EXISTS "bookings_requestedWorkerId_idx" ON "bookings"("requestedWorkerId");
CREATE INDEX IF NOT EXISTS "booking_events_actorUserId_idx" ON "booking_events"("actorUserId");
CREATE INDEX IF NOT EXISTS "idempotency_keys_expiresAt_idx" ON "idempotency_keys"("expiresAt");
CREATE INDEX IF NOT EXISTS "payments_createdByUserId_idx" ON "payments"("createdByUserId");
CREATE INDEX IF NOT EXISTS "refunds_paymentId_idx" ON "refunds"("paymentId");
CREATE INDEX IF NOT EXISTS "refunds_actorUserId_idx" ON "refunds"("actorUserId");
CREATE INDEX IF NOT EXISTS "commission_adjustments_bookingId_idx" ON "commission_adjustments"("bookingId");
CREATE INDEX IF NOT EXISTS "notifications_bookingId_idx" ON "notifications"("bookingId");
CREATE INDEX IF NOT EXISTS "favorites_workerId_idx" ON "favorites"("workerId");
CREATE INDEX IF NOT EXISTS "booking_series_serviceId_idx" ON "booking_series"("serviceId");
CREATE INDEX IF NOT EXISTS "booking_series_addressId_idx" ON "booking_series"("addressId");
CREATE INDEX IF NOT EXISTS "coupons_createdByUserId_idx" ON "coupons"("createdByUserId");
CREATE INDEX IF NOT EXISTS "reviews_customerId_idx" ON "reviews"("customerId");
CREATE INDEX IF NOT EXISTS "booking_messages_senderId_idx" ON "booking_messages"("senderId");
CREATE INDEX IF NOT EXISTS "reschedule_requests_requestedByUserId_idx" ON "reschedule_requests"("requestedByUserId");
CREATE INDEX IF NOT EXISTS "reschedule_requests_reviewedByUserId_idx" ON "reschedule_requests"("reviewedByUserId");
CREATE INDEX IF NOT EXISTS "quote_requests_serviceId_idx" ON "quote_requests"("serviceId");
CREATE INDEX IF NOT EXISTS "quote_proposals_workerId_idx" ON "quote_proposals"("workerId");
CREATE INDEX IF NOT EXISTS "quote_proposals_approvedByUserId_idx" ON "quote_proposals"("approvedByUserId");
CREATE INDEX IF NOT EXISTS "booking_photos_workerId_idx" ON "booking_photos"("workerId");
CREATE INDEX IF NOT EXISTS "reward_ledger_refBookingId_idx" ON "reward_ledger"("refBookingId");
CREATE INDEX IF NOT EXISTS "booking_parts_requestedByUserId_idx" ON "booking_parts"("requestedByUserId");
CREATE INDEX IF NOT EXISTS "analytics_daily_serviceId_idx" ON "analytics_daily"("serviceId");

-- 8. Cascade / SetNull -> Restrict (constraint names verified in prior migrations)
ALTER TABLE "reward_ledger" DROP CONSTRAINT "reward_ledger_userId_fkey";
ALTER TABLE "reward_ledger" ADD CONSTRAINT "reward_ledger_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "coupon_redemptions" DROP CONSTRAINT "coupon_redemptions_bookingId_fkey";
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "coupon_redemptions" DROP CONSTRAINT "coupon_redemptions_userId_fkey";
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "company_invoice_lines" DROP CONSTRAINT "company_invoice_lines_invoiceId_fkey";
ALTER TABLE "company_invoice_lines" ADD CONSTRAINT "company_invoice_lines_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "company_invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "booking_events" DROP CONSTRAINT "booking_events_bookingId_fkey";
ALTER TABLE "booking_events" ADD CONSTRAINT "booking_events_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "reviews" DROP CONSTRAINT "reviews_bookingId_fkey";
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reviews" DROP CONSTRAINT "reviews_workerId_fkey";
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "worker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reviews" DROP CONSTRAINT "reviews_customerId_fkey";
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "booking_messages" DROP CONSTRAINT "booking_messages_bookingId_fkey";
ALTER TABLE "booking_messages" ADD CONSTRAINT "booking_messages_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "reschedule_requests" DROP CONSTRAINT "reschedule_requests_bookingId_fkey";
ALTER TABLE "reschedule_requests" ADD CONSTRAINT "reschedule_requests_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "quote_proposals" DROP CONSTRAINT "quote_proposals_quoteRequestId_fkey";
ALTER TABLE "quote_proposals" ADD CONSTRAINT "quote_proposals_quoteRequestId_fkey" FOREIGN KEY ("quoteRequestId") REFERENCES "quote_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quote_proposals" DROP CONSTRAINT "quote_proposals_workerId_fkey";
ALTER TABLE "quote_proposals" ADD CONSTRAINT "quote_proposals_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "worker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "booking_photos" DROP CONSTRAINT "booking_photos_bookingId_fkey";
ALTER TABLE "booking_photos" ADD CONSTRAINT "booking_photos_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "booking_parts" DROP CONSTRAINT "booking_parts_bookingId_fkey";
ALTER TABLE "booking_parts" ADD CONSTRAINT "booking_parts_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Restrict (not SetNull) so deleting a pro/company/series cannot silently
-- orphan booking history. This intentionally blocks admin worker/company
-- deletes that still have bookings.
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_workerId_fkey";
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "worker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_companyId_fkey";
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_seriesId_fkey";
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "booking_series"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_requestedWorkerId_fkey";
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_requestedWorkerId_fkey" FOREIGN KEY ("requestedWorkerId") REFERENCES "worker_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 9. New FKs for previously loose actor columns ---------------------------------
-- Financial actors -> Restrict (a user with refunds/payments/settlements
-- cannot be deleted). Preservation columns -> SetNull (row survives).
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "worker_profiles" ADD CONSTRAINT "worker_profiles_verifiedByUserId_fkey" FOREIGN KEY ("verifiedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "worker_documents" ADD CONSTRAINT "worker_documents_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "worker_documents" ADD CONSTRAINT "worker_documents_verifiedByUserId_fkey" FOREIGN KEY ("verifiedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "worker_invites" ADD CONSTRAINT "worker_invites_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "booking_events" ADD CONSTRAINT "booking_events_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "quote_proposals" ADD CONSTRAINT "quote_proposals_approvedByUserId_fkey" FOREIGN KEY ("approvedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "reward_ledger" ADD CONSTRAINT "reward_ledger_refBookingId_fkey" FOREIGN KEY ("refBookingId") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "analytics_daily" ADD CONSTRAINT "analytics_daily_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "services"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 10. Worker double-booking --------------------------------------------
-- NOTE: an EXCLUDE constraint over tstzrange(slotStart, slotEnd) is not
-- possible here — tstzrange(timestamptz, timestamptz) is STABLE (its
-- volatility class), and exclusion/index expressions must be IMMUTABLE.
-- The race is instead closed in the app: acceptOffer/assignWorker lock the
-- worker_profiles row, then re-run overlap + daily-cap checks under the
-- lock (src/features/booking/dispatch.ts). If a future column stores slot
-- bounds as epoch integers or timestamp-without-tz, revisit an EXCLUDE.
-- Blocking statuses mirror BLOCKING_STATUSES in dispatch.ts for reference.

-- 11. Append-only triggers ---------------------------------------------------------
CREATE OR REPLACE FUNCTION raise_append_only() RETURNS trigger AS $$
BEGIN
  -- Fully append-only: audit trail and loyalty ledger never change.
  IF TG_TABLE_NAME IN ('audit_log', 'reward_ledger') THEN
    RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION '% is append-only (DELETE forbidden)', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
  END IF;

  -- UPDATE: frozen money/identity columns only; status/settlement columns stay writable.
  IF TG_TABLE_NAME = 'commission_ledger' THEN
    IF NEW."bookingId" IS DISTINCT FROM OLD."bookingId"
       OR NEW."workerId" IS DISTINCT FROM OLD."workerId"
       OR NEW."grossPaisa" IS DISTINCT FROM OLD."grossPaisa"
       OR NEW."commissionPaisa" IS DISTINCT FROM OLD."commissionPaisa" THEN
      RAISE EXCEPTION 'commission_ledger money columns are append-only' USING ERRCODE = 'restrict_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'payments' THEN
    IF NEW."bookingId" IS DISTINCT FROM OLD."bookingId"
       OR NEW."method" IS DISTINCT FROM OLD."method"
       OR NEW."providerRef" IS DISTINCT FROM OLD."providerRef"
       OR NEW."amountPaisa" IS DISTINCT FROM OLD."amountPaisa" THEN
      RAISE EXCEPTION 'payments money columns are append-only' USING ERRCODE = 'restrict_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'settlements' THEN
    IF NEW."amountPaisa" IS DISTINCT FROM OLD."amountPaisa"
       OR NEW."kind" IS DISTINCT FROM OLD."kind"
       OR NEW."workerId" IS DISTINCT FROM OLD."workerId" THEN
      RAISE EXCEPTION 'settlements amount/kind are append-only' USING ERRCODE = 'restrict_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'settlement_lines' THEN
    IF NEW."amountPaisa" IS DISTINCT FROM OLD."amountPaisa"
       OR NEW."settlementId" IS DISTINCT FROM OLD."settlementId"
       OR NEW."ledgerId" IS DISTINCT FROM OLD."ledgerId" THEN
      RAISE EXCEPTION 'settlement_lines are append-only' USING ERRCODE = 'restrict_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'refunds' THEN
    IF NEW."amountPaisa" IS DISTINCT FROM OLD."amountPaisa"
       OR NEW."commissionAdjustmentPaisa" IS DISTINCT FROM OLD."commissionAdjustmentPaisa"
       OR NEW."paymentId" IS DISTINCT FROM OLD."paymentId"
       OR NEW."bookingId" IS DISTINCT FROM OLD."bookingId" THEN
      RAISE EXCEPTION 'refunds money columns are append-only' USING ERRCODE = 'restrict_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'commission_adjustments' THEN
    IF NEW."amountPaisa" IS DISTINCT FROM OLD."amountPaisa"
       OR NEW."bookingId" IS DISTINCT FROM OLD."bookingId"
       OR NEW."workerId" IS DISTINCT FROM OLD."workerId" THEN
      RAISE EXCEPTION 'commission_adjustments money columns are append-only' USING ERRCODE = 'restrict_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'company_invoices' THEN
    IF OLD."status"::text IN ('SENT', 'PAID')
       AND NEW."totalPaisa" IS DISTINCT FROM OLD."totalPaisa" THEN
      RAISE EXCEPTION 'company_invoices totalPaisa is frozen once SENT/PAID' USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "audit_log_append_only" BEFORE UPDATE OR DELETE ON "audit_log" FOR EACH ROW EXECUTE FUNCTION raise_append_only();
CREATE TRIGGER "commission_ledger_append_only" BEFORE UPDATE OR DELETE ON "commission_ledger" FOR EACH ROW EXECUTE FUNCTION raise_append_only();
CREATE TRIGGER "payments_append_only" BEFORE UPDATE OR DELETE ON "payments" FOR EACH ROW EXECUTE FUNCTION raise_append_only();
CREATE TRIGGER "settlements_append_only" BEFORE UPDATE OR DELETE ON "settlements" FOR EACH ROW EXECUTE FUNCTION raise_append_only();
CREATE TRIGGER "settlement_lines_append_only" BEFORE UPDATE OR DELETE ON "settlement_lines" FOR EACH ROW EXECUTE FUNCTION raise_append_only();
CREATE TRIGGER "refunds_append_only" BEFORE UPDATE OR DELETE ON "refunds" FOR EACH ROW EXECUTE FUNCTION raise_append_only();
CREATE TRIGGER "commission_adjustments_append_only" BEFORE UPDATE OR DELETE ON "commission_adjustments" FOR EACH ROW EXECUTE FUNCTION raise_append_only();
CREATE TRIGGER "reward_ledger_append_only" BEFORE UPDATE OR DELETE ON "reward_ledger" FOR EACH ROW EXECUTE FUNCTION raise_append_only();
-- company_invoices: UPDATE-only guard (DELETE of a draft invoice stays possible).
CREATE TRIGGER "company_invoices_append_only" BEFORE UPDATE ON "company_invoices" FOR EACH ROW EXECUTE FUNCTION raise_append_only();

-- Invoice lines freeze with their parent once it is SENT/PAID.
CREATE OR REPLACE FUNCTION raise_invoice_line_frozen() RETURNS trigger AS $$
DECLARE
  parent_status text;
  parent_id text;
BEGIN
  parent_id := COALESCE(NEW."invoiceId", OLD."invoiceId");
  SELECT "status"::text INTO parent_status FROM "company_invoices" WHERE "id" = parent_id;
  IF parent_status IN ('SENT', 'PAID') THEN
    RAISE EXCEPTION 'company_invoice_lines are frozen once the invoice is SENT/PAID' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "company_invoice_lines_frozen" BEFORE INSERT OR UPDATE OR DELETE ON "company_invoice_lines" FOR EACH ROW EXECUTE FUNCTION raise_invoice_line_frozen();

-- 12. Round-2 additions --------------------------------------------------------
-- Enum values first in this section. This file has no BEGIN/COMMIT block.
-- On Postgres < 12, ALTER TYPE ... ADD VALUE cannot run inside a transaction
-- block with other commands: if this file is ever applied manually inside a
-- transaction on such a version, run the two ADD VALUE statements below
-- first, commit, then apply the rest. On Postgres >= 12 ADD VALUE may run in
-- a transaction, but the new values must not be *used* in that transaction;
-- the CHECK in 12d references them only as ::text literals (no rows are
-- written here), so it is safe either way.
ALTER TYPE "RewardKind" ADD VALUE IF NOT EXISTS 'REVERSE_REDEEM';
ALTER TYPE "RewardKind" ADD VALUE IF NOT EXISTS 'REVERSE_EARN';

-- 12a. Column additions ---------------------------------------------------------
ALTER TABLE "users" ADD COLUMN "emailVerifyTokenHash" TEXT;
ALTER TABLE "users" ADD COLUMN "emailVerifyExpiresAt" TIMESTAMP(3);
ALTER TABLE "users" ADD COLUMN "mfaFailedAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "users" ADD COLUMN "mfaLockoutUntil" TIMESTAMP(3);

ALTER TABLE "consent_records" ADD COLUMN "granted" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "notifications" ADD COLUMN "dedupeKey" TEXT;
CREATE UNIQUE INDEX "notifications_dedupeKey_key" ON "notifications"("dedupeKey");

-- 12b. WorkerDocument.uploadedAt: stamped by the PUT route, not the DB --------
-- Prior state (20261202040631_worker): TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP.
ALTER TABLE "worker_documents" ALTER COLUMN "uploadedAt" DROP DEFAULT;
ALTER TABLE "worker_documents" ALTER COLUMN "uploadedAt" DROP NOT NULL;

-- 12c. SupportAttachment reservations ------------------------------------------
-- Restrict on both FKs: tickets/users must not vanish while files hang off them.
CREATE TABLE "support_attachments" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_attachments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "support_attachments_key_key" ON "support_attachments"("key");
CREATE INDEX "support_attachments_ticketId_idx" ON "support_attachments"("ticketId");
CREATE INDEX "support_attachments_userId_createdAt_idx" ON "support_attachments"("userId", "createdAt");
CREATE INDEX "support_attachments_expiresAt_idx" ON "support_attachments"("expiresAt");

ALTER TABLE "support_attachments" ADD CONSTRAINT "support_attachments_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "support_tickets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_attachments" ADD CONSTRAINT "support_attachments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "support_attachments" ADD CONSTRAINT "support_attachments_size_check" CHECK ("sizeBytes" >= 0);
-- expiresAt > createdAt is intentionally not checked here (round-2 spec).

-- 12d. Reward sign-by-kind CHECK: add the specific reversal kinds --------------
-- REVERSE_EARN undoes a positive EARN/BONUS, so points <= 0.
-- REVERSE_REDEEM undoes a negative REDEEM (points returned), so points >= 0.
-- Legacy generic REVERSE stays unconstrained (either sign, existing rows).
ALTER TABLE "reward_ledger" DROP CONSTRAINT "reward_ledger_points_sign_check";
ALTER TABLE "reward_ledger" ADD CONSTRAINT "reward_ledger_points_sign_check" CHECK (
  ("kind"::text IN ('EARN', 'BONUS') AND "points" >= 0)
  OR ("kind"::text IN ('REDEEM', 'REVERSE_EARN') AND "points" <= 0)
  OR ("kind"::text = 'REVERSE_REDEEM' AND "points" >= 0)
  OR "kind"::text = 'REVERSE'
);
