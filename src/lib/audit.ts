import type { Prisma } from "@prisma/client";

/**
 * Append-only office action log. Call from inside the same transaction as the
 * action it records. Metadata must never contain phone numbers, addresses,
 * tokens or KYC.
 */
export const AUDIT_ACTIONS = [
  "BOOKING_ASSIGN",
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
  "COUPON_DEACTIVATE",  "STAFF_SUSPEND",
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

export async function writeAudit(db: AuditDb, entry: AuditEntry): Promise<void> {
  await db.auditLog.create({
    data: {
      actorUserId: entry.actorUserId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      reason: entry.reason ?? null,
      ...(entry.metadata === undefined ? {} : { metadata: entry.metadata }),
    },
  });
}
