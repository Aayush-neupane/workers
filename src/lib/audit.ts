import type { Prisma } from "@prisma/client";
import { AppError } from "./errors.ts";
import { REDACTED, isSensitiveKey, scrubText } from "./logger.ts";

/**
 * Append-only office action log. Call from inside the same transaction as the
 * action it records. Metadata must never contain phone numbers, addresses,
 * tokens or KYC.
 */
export const AUDIT_ACTIONS = [
  "BOOKING_ASSIGN",
  "BOOKING_REASSIGN",
  "BOOKING_CANCEL",
  "BOOKING_OVERRIDE_COMPLETE",
  "RESCHEDULE_APPROVE",
  "RESCHEDULE_REJECT",
  "WORKER_VERIFY",
  "WORKER_REJECT",
  "WORKER_SUSPEND",
  "WORKER_RESTORE",
  "WORKER_INVITE",
  "WORKER_DOCUMENT_UPLOAD",
  "WORKER_DOCUMENT_REVIEW",
  "CATEGORY_CREATE",
  "CATEGORY_UPDATE",
  "SERVICE_CREATE",
  "SERVICE_UPDATE",
  "SETTLEMENT_CREATE",
  "PAYMENT_CONFIRM",
  "REFUND_CREATE",
  "SUPPORT_REPLY",
  "SUPPORT_RESOLVE",
  "STAFF_CREATE",
  "STAFF_UPDATE",
  "COUPON_CREATE",
  "COUPON_DEACTIVATE",
  "STAFF_SUSPEND",
  "STAFF_RESTORE",
  "STAFF_REMOVE",
  "REVIEW_APPROVE",
  "REVIEW_REJECT",
  "SETTING_UPDATE",
  "BROADCAST_SEND",
  "QUOTE_PROPOSAL_DECIDE",
  "COMPANY_CREATE",
  "COMPANY_UPDATE",
  "COMPANY_MEMBER_ADD",
  "COMPANY_MEMBER_REMOVE",
  "COMPANY_INVOICE_CREATE",
  "COMPANY_INVOICE_STATUS",
  "BOOKING_NO_SHOW",
  "COMPANY_REQUEST",
  "QUOTE_ACCEPT",
  "QUOTE_PRICE",
  "MFA_SETUP_START",
  "MFA_SETUP_CONFIRM",
  "MFA_SETUP_FAIL",
  "WORKER_DOCUMENT_READ",
  "WORKER_PROFILE_UPDATE",
  "WORKER_SUBMIT_REVIEW",
  "WORKER_AVAILABILITY_UPDATE",
  "PAYMENT_INITIATE",
  "PAYMENT_WEBHOOK_MISMATCH",
  "PAYMENT_WEBHOOK_FAILED",
  "PAYMENT_WEBHOOK_CONFLICT",
  "FINANCE_EXPORT",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

type AuditDb = Pick<Prisma.TransactionClient, "auditLog">;

export type AuditEntry = {
  actorUserId: string | null;
  action: AuditAction;
  entityType: string;
  entityId: string;
  reason?: string | null;
  metadata?: Prisma.InputJsonValue;
};

/** Keys that must never reach the append-only log at all. */
const HARD_SENSITIVE_KEY =
  /(phone|msisdn|otp|password|passwd|secret|token|authorization|cookie|card|signature|session|kyc|completioncode)/i;

/**
 * Write-boundary scrub for audit rows: hard secrets are rejected outright,
 * other logger-sensitive values (names, codes, recipients, ...) are
 * redacted, and free text in string values is scrubbed for phones/tokens.
 * Existing callers pass only soft keys (workerName, code, documentId), so
 * their rows still write — with those values redacted.
 */
function scrubAuditValue(value: unknown, depth: number): unknown {
  if (depth > 8) return "[truncated]";
  if (typeof value === "string") return scrubText(value);
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map((item) => scrubAuditValue(item, depth + 1));
  if (value !== null && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (HARD_SENSITIVE_KEY.test(key)) {
        throw new AppError("VALIDATION", "Audit metadata contains a sensitive field.", 422);
      }
      output[key] = isSensitiveKey(key) ? REDACTED : scrubAuditValue(entry, depth + 1);
    }
    return output;
  }
  return value;
}

export async function writeAudit(db: AuditDb, entry: AuditEntry): Promise<void> {
  const metadata =
    entry.metadata === undefined
      ? undefined
      : (scrubAuditValue(entry.metadata, 0) as Prisma.InputJsonValue);
  await db.auditLog.create({
    data: {
      actorUserId: entry.actorUserId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      reason: entry.reason ? scrubText(entry.reason) : null,
      ...(metadata === undefined ? {} : { metadata }),
    },
  });
}
