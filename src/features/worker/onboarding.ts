import "server-only";
import { createHmac, randomInt } from "node:crypto";
import type { DocumentKind, DocumentStatus, VerificationState } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit, type AuditAction } from "@/lib/audit";
import { getEnv } from "@/lib/env";
import { isValidPayoutAccountNo } from "@/contracts/worker";
import { effectiveCommissionPaisa, payoutNetPaisa } from "@/features/admin/settlement";
import { meetsSubmitGate, REQUIRED_DOCUMENT_KINDS } from "./submit-gate";
import {
  ALLOWED_UPLOAD_TYPES,
  MAX_UPLOAD_BYTES,
  createUploadTicket,
  documentKey,
  signedReadUrl,
} from "@/lib/storage";
import { isValidAvailabilityRow, type AvailabilityRow } from "./availability";

export const INVITE_DAYS = 7;
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_DOCUMENTS_PER_KIND = 3;

/** Invite codes are stored HMAC-SHA256 under AUTH_SECRET, never plain hashes. */
function inviteCodeHash(code: string): string {
  return createHmac("sha256", getEnv().AUTH_SECRET).update(code, "utf8").digest("hex");
}

const AUDIT_PROFILE_UPDATE: AuditAction = "WORKER_PROFILE_UPDATE";
const AUDIT_SUBMIT_REVIEW: AuditAction = "WORKER_SUBMIT_REVIEW";
const AUDIT_AVAILABILITY_UPDATE: AuditAction = "WORKER_AVAILABILITY_UPDATE";

/** Short code the office reads out; only the hash is stored. */
export function generateInviteCode(): string {
  let code = "";
  for (let index = 0; index < 8; index += 1) {
    code += INVITE_ALPHABET[randomInt(0, INVITE_ALPHABET.length)];
  }
  return code;
}

/** Kept out of the component so render stays pure. */
export function inviteExpired(expiresAt: Date): boolean {
  return expiresAt.getTime() <= Date.now();
}

export type DocumentView = {
  id: string;
  kind: DocumentKind;
  status: DocumentStatus;
  note: string | null;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  uploadedByName: string | null;
  verifiedByName: string | null;
  verifiedAt: string | null;
  url: string | null;
};

export type WorkerOnboardingView = {
  profileId: string;
  displayName: string;
  state: VerificationState;
  isActive: boolean;
  submittedAt: string | null;
  verifiedAt: string | null;
  verifiedByName: string | null;
  reviewNote: string | null;
  payoutMethod: string | null;
  payoutAccountName: string | null;
  payoutAccountNoMasked: string | null;
  documents: DocumentView[];
  availability: AvailabilityRow[];
  canSubmit: boolean;
  services: string[];
};

function maskAccount(account: string | null): string | null {
  if (!account) return null;
  const tail = account.slice(-4);
  return `•••• ${tail}`;
}

export async function createWorkerInvite(input: {
  adminUserId: string;
  name: string;
  phone: string;
  categorySlug: string;
}): Promise<{ code: string; expiresAt: Date }> {
  const prisma = getPrisma();
  const category = await prisma.category.findFirst({
    where: { slug: input.categorySlug, isActive: true },
    select: { id: true },
  });
  if (!category) throw new AppError("NOT_FOUND", "That category does not exist.", 404);

  const code = generateInviteCode();
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60_000);

  await prisma.$transaction(async (tx) => {
    // A fresh invite supersedes every unaccepted one for the same phone.
    await tx.workerInvite.updateMany({
      where: { phone: input.phone, acceptedAt: null },
      data: { expiresAt: new Date() },
    });
    const invite = await tx.workerInvite.create({
      data: {
        phone: input.phone,
        name: input.name,
        categoryId: category.id,
        codeHash: inviteCodeHash(code),
        expiresAt,
        createdByUserId: input.adminUserId,
      },
      select: { id: true },
    });
    await writeAudit(tx, {
      actorUserId: input.adminUserId,
      action: "WORKER_INVITE",
      entityType: "worker_invite",
      entityId: invite.id,
      metadata: { categoryId: category.id },
    });
  });

  // Read-out only: the office reads the code to the pro. No SMS is sent, so
  // there is no link to intercept; the code works once for that phone number.
  return { code, expiresAt };
}

export async function acceptWorkerInvite(input: {
  userId: string;
  phone: string;
  code: string;
}): Promise<void> {
  const prisma = getPrisma();

  await prisma.$transaction(async (tx) => {
    const invite = await tx.workerInvite.findUnique({
      where: { codeHash: inviteCodeHash(input.code) },
      select: {
        id: true,
        phone: true,
        name: true,
        categoryId: true,
        expiresAt: true,
        acceptedAt: true,
      },
    });

    if (!invite) throw new AppError("NOT_FOUND", "That invite code is not valid.", 404);
    if (invite.acceptedAt) throw new AppError("CONFLICT", "This invite was already used.", 409);
    if (invite.expiresAt.getTime() <= Date.now()) {
      throw new AppError("CONFLICT", "This invite has expired. Ask the office for a new one.", 409);
    }
    if (invite.phone !== input.phone) {
      throw new AppError("FORBIDDEN", "Sign in with the phone number this invite was sent to.", 403);
    }

    const category = await tx.category.findUnique({
      where: { id: invite.categoryId },
      select: { isActive: true },
    });
    if (!category?.isActive) {
      throw new AppError("CONFLICT", "That category is no longer offered. Ask the office.", 409);
    }

    const services = await tx.service.findMany({
      where: { categoryId: invite.categoryId, isActive: true },
      select: { id: true },
    });
    if (services.length === 0) {
      throw new AppError("CONFLICT", "That category has no active services yet. Ask the office.", 409);
    }

    const existing = await tx.workerProfile.findUnique({
      where: { userId: input.userId },
      select: { id: true, verificationState: true },
    });
    if (existing?.verificationState === "SUSPENDED" || existing?.verificationState === "REJECTED") {
      throw new AppError("CONFLICT", "This account needs to be rebound by the office.", 409);
    }

    const profile =
      existing ??
      (await tx.workerProfile.create({
        data: {
          userId: input.userId,
          displayName: invite.name.split(" ")[0] ?? invite.name,
          verificationState: "AWAITING_DOCUMENTS",
          isActive: false,
        },
        select: { id: true },
      }));

    await tx.workerService.createMany({
      data: services.map((service) => ({ workerId: profile.id, serviceId: service.id })),
      skipDuplicates: true,
    });

    // No WORKER role here: it is granted only when verification is approved.
    // The conditional claim lets exactly one racing accept win.
    const claimed = await tx.workerInvite.updateMany({
      where: { id: invite.id, acceptedAt: null, expiresAt: { gt: new Date() } },
      data: { acceptedAt: new Date(), workerId: profile.id },
    });
    if (claimed.count !== 1) {
      throw new AppError("CONFLICT", "This invite was already used.", 409);
    }

    await writeAudit(tx, {
      actorUserId: input.userId,
      action: "WORKER_INVITE",
      entityType: "worker_invite",
      entityId: invite.id,
      metadata: { accepted: true, categoryId: invite.categoryId },
    });
  });
}

function toOnboardingView(
  profile: {
    id: string;
    displayName: string;
    verificationState: VerificationState;
    isActive: boolean;
    submittedAt: Date | null;
    verifiedAt: Date | null;
    verifiedByUserId: string | null;
    reviewNote: string | null;
    payoutMethod: string | null;
    payoutAccountName: string | null;
    payoutAccountNo: string | null;
    documents: {
      id: string;
      kind: DocumentKind;
      status: DocumentStatus;
      note: string | null;
      contentType: string;
      sizeBytes: number;
      uploadedAt: Date | null;
      uploadedByUserId: string | null;
      verifiedByUserId: string | null;
      verifiedAt: Date | null;
      storageKey: string;
    }[];
    availability: { weekday: number; startMinute: number; endMinute: number }[];
    services: { service: { name: string } }[];
  },
  staffNames: Map<string, string>,
): WorkerOnboardingView {
  const canSubmit =
    (profile.verificationState === "AWAITING_DOCUMENTS" ||
      profile.verificationState === "REJECTED") &&
    meetsSubmitGate({
      documents: profile.documents,
      payoutMethod: profile.payoutMethod,
      payoutAccountName: profile.payoutAccountName,
      payoutAccountNo: profile.payoutAccountNo,
      availabilityCount: profile.availability.length,
    });

  // Signed URLs only for the latest few documents per kind, newest first
  // (unconfirmed tickets with no uploadedAt sort last).
  const newestFirst = [...profile.documents].sort(
    (left, right) => (right.uploadedAt?.getTime() ?? -1) - (left.uploadedAt?.getTime() ?? -1),
  );
  const perKindCount = new Map<DocumentKind, number>();
  const visibleDocuments = newestFirst.filter((document) => {
    const count = perKindCount.get(document.kind) ?? 0;
    if (count >= MAX_DOCUMENTS_PER_KIND) return false;
    perKindCount.set(document.kind, count + 1);
    return true;
  });

  return {
    profileId: profile.id,
    displayName: profile.displayName,
    state: profile.verificationState,
    isActive: profile.isActive,
    submittedAt: profile.submittedAt?.toISOString() ?? null,
    verifiedAt: profile.verifiedAt?.toISOString() ?? null,
    verifiedByName: profile.verifiedByUserId
      ? staffNames.get(profile.verifiedByUserId) ?? null
      : null,
    reviewNote: profile.reviewNote,
    payoutMethod: profile.payoutMethod,
    payoutAccountName: profile.payoutAccountName,
    payoutAccountNoMasked: maskAccount(profile.payoutAccountNo),
    documents: visibleDocuments.map((doc) => ({
      id: doc.id,
      kind: doc.kind,
      status: doc.status,
      note: doc.note,
      contentType: doc.contentType,
      sizeBytes: doc.sizeBytes,
      uploadedAt: doc.uploadedAt?.toISOString() ?? doc.verifiedAt?.toISOString() ?? "",
      uploadedByName: doc.uploadedByUserId ? staffNames.get(doc.uploadedByUserId) ?? null : null,
      verifiedByName: doc.verifiedByUserId ? staffNames.get(doc.verifiedByUserId) ?? null : null,
      verifiedAt: doc.verifiedAt?.toISOString() ?? null,
      url: signedReadUrl(doc.storageKey),
    })),
    availability: profile.availability.map((row) => ({
      weekday: row.weekday,
      startMinute: row.startMinute,
      endMinute: row.endMinute,
    })),
    canSubmit,
    services: profile.services.map((row) => row.service.name),
  };
}

function staffIdsOf(profiles: { verifiedByUserId: string | null; documents: { uploadedByUserId: string | null; verifiedByUserId: string | null }[] }[]): string[] {
  return [
    ...new Set(
      profiles.flatMap((profile) => [
        ...profile.documents.flatMap((doc) =>
          [doc.uploadedByUserId, doc.verifiedByUserId].filter((id): id is string => Boolean(id)),
        ),
        ...(profile.verifiedByUserId ? [profile.verifiedByUserId] : []),
      ]),
    ),
  ];
}

async function staffNameMap(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const staff = await getPrisma().user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  return new Map(staff.map((row) => [row.id, row.name]));
}

export async function getWorkerOnboarding(userId: string): Promise<WorkerOnboardingView | null> {
  const prisma = getPrisma();
  const profile = await prisma.workerProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      displayName: true,
      verificationState: true,
      isActive: true,
      submittedAt: true,
      verifiedAt: true,
      verifiedByUserId: true,
      reviewNote: true,
      payoutMethod: true,
      payoutAccountName: true,
      payoutAccountNo: true,
      documents: { orderBy: { uploadedAt: "desc" } },
      availability: { orderBy: { weekday: "asc" } },
      services: { select: { service: { select: { name: true } } } },
    },
  });
  if (!profile) return null;

  return toOnboardingView(profile, await staffNameMap(staffIdsOf([profile])));
}

/**
 * States where the pro must not edit profile, availability or documents.
 * VERIFIED pros may still edit payout/availability/name and replace
 * documents (new uploads go through review; the profile stays VERIFIED).
 */
const LOCKED_STATES: VerificationState[] = ["UNDER_REVIEW", "SUSPENDED"];

function assertEditable(state: VerificationState, what: string): void {
  if (LOCKED_STATES.includes(state)) {
    throw new AppError("CONFLICT", `${what} is locked right now.`, 409);
  }
}

export async function updateWorkerProfile(input: {
  userId: string;
  patch: {
    displayName?: string;
    payoutMethod?: "BANK" | "ESEWA" | "KHALTI";
    payoutAccountName?: string;
    payoutAccountNo?: string;
  };
}): Promise<void> {
  const prisma = getPrisma();
  const profile = await prisma.workerProfile.findUnique({
    where: { userId: input.userId },
    select: { id: true, verificationState: true, payoutMethod: true, payoutAccountNo: true },
  });
  if (!profile) throw new AppError("FORBIDDEN", "Only invited pros have a worker profile.", 403);
  assertEditable(profile.verificationState, "Profile details");

  // The request schema cannot see the stored method, so the effective
  // method + account pair is format-checked here before anything is written.
  const effectiveMethod = input.patch.payoutMethod ?? profile.payoutMethod;
  const effectiveAccountNo = input.patch.payoutAccountNo ?? profile.payoutAccountNo;
  if (
    (input.patch.payoutAccountNo !== undefined || input.patch.payoutMethod !== undefined) &&
    effectiveAccountNo &&
    (!effectiveMethod || !isValidPayoutAccountNo(effectiveMethod, effectiveAccountNo))
  ) {
    throw new AppError("VALIDATION", "Check the payout account number for this method.", 422);
  }

  const changedFields = Object.keys(input.patch).filter(
    (key) => input.patch[key as keyof typeof input.patch] !== undefined,
  );

  await prisma.$transaction(async (tx) => {
    const updated = await tx.workerProfile.updateMany({
      where: { id: profile.id, verificationState: { notIn: LOCKED_STATES } },
      data: {
        ...(input.patch.displayName !== undefined ? { displayName: input.patch.displayName } : {}),
        ...(input.patch.payoutMethod !== undefined ? { payoutMethod: input.patch.payoutMethod } : {}),
        ...(input.patch.payoutAccountName !== undefined
          ? { payoutAccountName: input.patch.payoutAccountName }
          : {}),
        ...(input.patch.payoutAccountNo !== undefined
          ? { payoutAccountNo: input.patch.payoutAccountNo }
          : {}),
      },
    });
    if (updated.count !== 1) {
      throw new AppError("CONFLICT", "Profile details is locked right now.", 409);
    }
    // Field names only: payout values never enter the audit log.
    await writeAudit(tx, {
      actorUserId: input.userId,
      action: AUDIT_PROFILE_UPDATE,
      entityType: "worker",
      entityId: profile.id,
      metadata: { changedFields },
    });
  });
}

export type UploadTicketView = { documentId: string; uploadUrl: string; method: "PUT" };

/** Issues a short-lived upload ticket and records the document metadata. */
export async function requestDocumentUpload(input: {
  userId: string;
  kind: DocumentKind;
  contentType: string;
  sizeBytes: number;
}): Promise<UploadTicketView> {
  const prisma = getPrisma();
  if (!ALLOWED_UPLOAD_TYPES.includes(input.contentType) || input.sizeBytes > MAX_UPLOAD_BYTES) {
    throw new AppError("VALIDATION", "Upload a JPEG, PNG, WebP or PDF file up to 5 MB.", 422);
  }

  return prisma.$transaction(async (tx) => {
    const profile = await tx.workerProfile.findUnique({
      where: { userId: input.userId },
      select: { id: true, verificationState: true },
    });
    if (!profile) throw new AppError("FORBIDDEN", "Only invited pros can upload documents.", 403);
    // VERIFIED pros may replace a document; the new row stays PENDING for
    // review while the profile remains VERIFIED.
    assertEditable(profile.verificationState, "Documents");

    const pendingCount = await tx.workerDocument.count({
      where: { workerId: profile.id, kind: input.kind, status: "PENDING" },
    });
    if (pendingCount >= MAX_DOCUMENTS_PER_KIND) {
      throw new AppError(
        "CONFLICT",
        "Too many uploads are waiting for review. Ask the office if a file is stuck.",
        409,
      );
    }

    const key = documentKey(profile.id, input.kind);
    const ticket = createUploadTicket({
      key,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      actorId: input.userId,
    });

    const document = await tx.workerDocument.create({
      data: {
        workerId: profile.id,
        kind: input.kind,
        storageKey: key,
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
      },
      select: { id: true },
    });

    await writeAudit(tx, {
      actorUserId: input.userId,
      action: "WORKER_DOCUMENT_UPLOAD",
      entityType: "worker",
      entityId: profile.id,
      metadata: { documentId: document.id, kind: input.kind },
    });

    const encodedKey = key.split("/").map(encodeURIComponent).join("/");
    return {
      documentId: document.id,
      uploadUrl: `/api/v1/uploads/${encodedKey}?token=${encodeURIComponent(ticket.token)}`,
      method: "PUT" as const,
    };
  });
}

/** Office upload: recorded with the uploader so the pro page shows who added it. */
export async function adminRequestDocumentUpload(input: {
  workerId: string;
  actorUserId: string;
  kind: DocumentKind;
  contentType: string;
  sizeBytes: number;
}): Promise<UploadTicketView> {
  if (!ALLOWED_UPLOAD_TYPES.includes(input.contentType) || input.sizeBytes > MAX_UPLOAD_BYTES) {
    throw new AppError("VALIDATION", "Upload a JPEG, PNG, WebP or PDF file up to 5 MB.", 422);
  }

  const prisma = getPrisma();

  const document = await prisma.$transaction(async (tx) => {
    const profile = await tx.workerProfile.findUnique({
      where: { id: input.workerId },
      select: { id: true, verificationState: true },
    });
    if (!profile) throw new AppError("NOT_FOUND", "That pro does not exist.", 404);
    // BLOCKED(schema): no needsReReview flag exists, so office uploads stay
    // locked for VERIFIED pros too (the self-service path allows VERIFIED).
    if (
      profile.verificationState === "VERIFIED" ||
      profile.verificationState === "UNDER_REVIEW" ||
      profile.verificationState === "SUSPENDED"
    ) {
      throw new AppError("CONFLICT", "Documents are locked for this profile right now.", 409);
    }
    const pendingCount = await tx.workerDocument.count({
      where: { workerId: profile.id, kind: input.kind, status: "PENDING" },
    });
    if (pendingCount >= MAX_DOCUMENTS_PER_KIND) {
      throw new AppError("CONFLICT", "Too many uploads are waiting for review for this document.", 409);
    }

    const key = documentKey(profile.id, input.kind);
    const ticket = createUploadTicket({
      key,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      actorId: input.actorUserId,
    });

    const created = await tx.workerDocument.create({
      data: {
        workerId: profile.id,
        kind: input.kind,
        storageKey: key,
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
        uploadedByUserId: input.actorUserId,
      },
      select: { id: true },
    });
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "WORKER_DOCUMENT_UPLOAD",
      entityType: "worker",
      entityId: profile.id,
      metadata: { documentId: created.id, kind: input.kind },
    });

    const encodedKey = key.split("/").map(encodeURIComponent).join("/");
    return {
      documentId: created.id,
      uploadUrl: `/api/v1/uploads/${encodedKey}?token=${encodeURIComponent(ticket.token)}`,
      method: "PUT" as const,
    };
  });

  return document;
}

/** Marks one KYC document verified or rejected and records the reviewer. */
export async function reviewWorkerDocument(input: {
  workerId: string;
  documentId: string;
  actorUserId: string;
  decision: "approve" | "reject";
  note?: string;
}): Promise<void> {
  const prisma = getPrisma();

  await prisma.$transaction(async (tx) => {
    const document = await tx.workerDocument.findFirst({
      where: { id: input.documentId, workerId: input.workerId },
      select: { id: true, kind: true },
    });
    if (!document) throw new AppError("NOT_FOUND", "That document does not exist.", 404);

    // PENDING-only: a second reviewer racing this one loses with a 409.
    const reviewed = await tx.workerDocument.updateMany({
      where: { id: document.id, workerId: input.workerId, status: "PENDING" },
      data: {
        status: input.decision === "approve" ? "VERIFIED" : "REJECTED",
        verifiedByUserId: input.actorUserId,
        verifiedAt: new Date(),
        note: input.note ?? null,
      },
    });
    if (reviewed.count !== 1) {
      throw new AppError("CONFLICT", "This document was already reviewed.", 409);
    }
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "WORKER_DOCUMENT_REVIEW",
      entityType: "worker",
      entityId: input.workerId,
      reason: input.note ?? null,
      metadata: { documentId: document.id, kind: document.kind, decision: input.decision },
    });
  });
}

/** Marks the profile ready for the verification officer. */
export async function submitForReview(userId: string): Promise<void> {
  const prisma = getPrisma();

  await prisma.$transaction(async (tx) => {
    const profile = await tx.workerProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        verificationState: true,
        payoutMethod: true,
        payoutAccountName: true,
        payoutAccountNo: true,
        documents: { select: { kind: true, status: true, uploadedAt: true } },
        availability: { select: { id: true } },
      },
    });
    if (!profile) throw new AppError("FORBIDDEN", "Only invited pros can submit a profile.", 403);
    if (profile.verificationState !== "AWAITING_DOCUMENTS" && profile.verificationState !== "REJECTED") {
      throw new AppError("CONFLICT", "This profile is already with the verification team.", 409);
    }
    if (
      !meetsSubmitGate({
        documents: profile.documents,
        payoutMethod: profile.payoutMethod,
        payoutAccountName: profile.payoutAccountName,
        payoutAccountNo: profile.payoutAccountNo,
        availabilityCount: profile.availability.length,
      })
    ) {
      throw new AppError(
        "VALIDATION",
        "Add your citizenship and photo, a payout account and your availability before submitting.",
        422,
      );
    }

    const claimed = await tx.workerProfile.updateMany({
      where: { id: profile.id, verificationState: { in: ["AWAITING_DOCUMENTS", "REJECTED"] } },
      data: { verificationState: "UNDER_REVIEW", submittedAt: new Date() },
    });
    if (claimed.count !== 1) {
      throw new AppError("CONFLICT", "This profile is already with the verification team.", 409);
    }
    await writeAudit(tx, {
      actorUserId: userId,
      action: AUDIT_SUBMIT_REVIEW,
      entityType: "worker",
      entityId: profile.id,
      metadata: { changedFields: ["verificationState"] },
    });
  });
}

export type VerificationQueueItem = WorkerOnboardingView & {
  workerId: string;
  phone: string;
  name: string;
  services: string[];
};

export async function listVerificationQueue(): Promise<VerificationQueueItem[]> {
  const prisma = getPrisma();
  // One query for every profile in the queue; staff names resolve in one more.
  const rows = await prisma.workerProfile.findMany({
    where: { verificationState: { in: ["UNDER_REVIEW", "REJECTED"] } },
    orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }],
    include: {
      user: { select: { phone: true, name: true } },
      documents: { orderBy: { uploadedAt: "desc" } },
      availability: { orderBy: { weekday: "asc" } },
      services: { select: { service: { select: { name: true } } } },
    },
  });

  const staffNames = await staffNameMap(staffIdsOf(rows));
  return rows.map((row) => ({
    ...toOnboardingView(row, staffNames),
    workerId: row.id,
    phone: row.user.phone,
    name: row.user.name || row.displayName,
    services: row.services.map((entry) => entry.service.name),
  }));
}

/** Approve or reject. Approval activates the pro and grants the role. */
export async function reviewWorker(input: {
  workerId: string;
  decision: "approve" | "reject";
  note?: string;
  reviewerId: string;
}): Promise<void> {
  const prisma = getPrisma();

  await prisma.$transaction(async (tx) => {
    const worker = await tx.workerProfile.findUnique({
      where: { id: input.workerId },
      select: {
        id: true,
        userId: true,
        verificationState: true,
        submittedAt: true,
        payoutMethod: true,
        payoutAccountName: true,
        payoutAccountNo: true,
      },
    });
    if (!worker) throw new AppError("NOT_FOUND", "That pro does not exist.", 404);
    if (worker.verificationState !== "UNDER_REVIEW") {
      throw new AppError("CONFLICT", "Only submitted profiles can be reviewed.", 409);
    }

    if (input.decision === "approve") {
      // Revalidate inside the transaction: documents are approved one by one
      // through the document review flow, never bulk-verified here.
      const payoutOk =
        Boolean(worker.payoutMethod) &&
        (worker.payoutAccountName?.trim().length ?? 0) >= 2 &&
        Boolean(worker.payoutAccountNo?.trim());
      const documents = await tx.workerDocument.findMany({
        where: { workerId: worker.id },
        select: { kind: true, status: true, uploadedAt: true },
      });
      const verifiedKinds = new Set(
        documents
          .filter((document) => document.status === "VERIFIED" && document.uploadedAt !== null)
          .map((document) => document.kind),
      );
      const documentsOk = REQUIRED_DOCUMENT_KINDS.every((kind) => verifiedKinds.has(kind));
      const availabilityCount = await tx.workerAvailability.count({
        where: { workerId: worker.id },
      });
      if (!payoutOk || !documentsOk || availabilityCount === 0) {
        throw new AppError(
          "CONFLICT",
          "This profile is missing verified documents, payout details or availability.",
          409,
        );
      }
    }

    // Conditional UNDER_REVIEW -> decision: a second reviewer loses the race.
    // Pending documents are left untouched either way.
    const transitioned = await tx.workerProfile.updateMany({
      where: { id: worker.id, verificationState: "UNDER_REVIEW" },
      data:
        input.decision === "approve"
          ? {
              verificationState: "VERIFIED",
              isActive: true,
              verifiedAt: new Date(),
              verifiedByUserId: input.reviewerId,
              reviewNote: input.note ?? null,
            }
          : {
              verificationState: "REJECTED",
              isActive: false,
              verifiedByUserId: input.reviewerId,
              reviewNote: input.note ?? "Documents did not pass verification.",
            },
    });
    if (transitioned.count !== 1) {
      throw new AppError("CONFLICT", "This profile was already reviewed.", 409);
    }

    if (input.decision === "approve") {
      await tx.userRole.upsert({
        where: { userId_role: { userId: worker.userId, role: "WORKER" } },
        update: {},
        create: { userId: worker.userId, role: "WORKER" },
      });
    } else {
      await tx.userRole.deleteMany({
        where: { userId: worker.userId, role: "WORKER" },
      });
    }

    await writeAudit(tx, {
      actorUserId: input.reviewerId,
      action: input.decision === "approve" ? "WORKER_VERIFY" : "WORKER_REJECT",
      entityType: "worker",
      entityId: worker.id,
      reason: input.note ?? null,
    });
  });
}

export async function getAvailability(userId: string): Promise<AvailabilityRow[]> {
  const prisma = getPrisma();
  const profile = await prisma.workerProfile.findUnique({
    where: { userId },
    select: { availability: { orderBy: { weekday: "asc" } } },
  });
  if (!profile) throw new AppError("FORBIDDEN", "Only pros have availability.", 403);
  return profile.availability.map((row) => ({
    weekday: row.weekday,
    startMinute: row.startMinute,
    endMinute: row.endMinute,
  }));
}

export async function replaceAvailability(userId: string, rows: AvailabilityRow[]): Promise<void> {
  const prisma = getPrisma();
  for (const row of rows) {
    if (!isValidAvailabilityRow(row)) {
      throw new AppError("VALIDATION", "Check the times for each day.", 422);
    }
  }

  await prisma.$transaction(async (tx) => {
    const profile = await tx.workerProfile.findUnique({
      where: { userId },
      select: { id: true, verificationState: true },
    });
    if (!profile) throw new AppError("FORBIDDEN", "Only pros have availability.", 403);
    assertEditable(profile.verificationState, "Availability");

    // Conditional claim: fail if the profile locked between read and write.
    const claimed = await tx.workerProfile.updateMany({
      where: { id: profile.id, verificationState: { notIn: LOCKED_STATES } },
      data: { verificationState: profile.verificationState },
    });
    if (claimed.count !== 1) {
      throw new AppError("CONFLICT", "Availability is locked right now.", 409);
    }

    await tx.workerAvailability.deleteMany({ where: { workerId: profile.id } });
    if (rows.length > 0) {
      await tx.workerAvailability.createMany({
        data: rows.map((row) => ({
          workerId: profile.id,
          weekday: row.weekday,
          startMinute: row.startMinute,
          endMinute: row.endMinute,
        })),
      });
    }

    await writeAudit(tx, {
      actorUserId: userId,
      action: AUDIT_AVAILABILITY_UPDATE,
      entityType: "worker",
      entityId: profile.id,
      metadata: { changedFields: ["availability"] },
    });
  });
}

export type EarningsView = {
  grossPaisa: number;
  commissionPaisa: number;
  netPaisa: number;
  commissionDuePaisa: number;
  commissionSettledPaisa: number;
  payoutDuePaisa: number;
  payoutPaidPaisa: number;
  jobs: number;
  /** Derived from completed bookings, not the stored counter (see tiers). */
  completedJobs: number;
};

export async function getWorkerEarnings(userId: string): Promise<EarningsView | null> {
  const prisma = getPrisma();
  const profile = await prisma.workerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (!profile) return null;

  // Fully-reversed cancelled bookings (commission adjusted back to zero)
  // count for nothing: no gross, no job, no payout.
  const cancelled = await prisma.commissionLedger.findMany({
    where: { workerId: profile.id, booking: { status: "CANCELLED" } },
    select: { bookingId: true, commissionPaisa: true },
  });
  let excludedBookingIds: string[] = [];
  if (cancelled.length > 0) {
    const adjustments = await prisma.commissionAdjustment.groupBy({
      by: ["bookingId"],
      where: { bookingId: { in: cancelled.map((row) => row.bookingId) } },
      _sum: { amountPaisa: true },
    });
    const adjustmentByBooking = new Map(
      adjustments.map((row) => [row.bookingId, row._sum.amountPaisa ?? 0]),
    );
    excludedBookingIds = cancelled
      .filter(
        (row) =>
          effectiveCommissionPaisa(
            row.commissionPaisa,
            adjustmentByBooking.get(row.bookingId) ?? 0,
          ) === 0,
      )
      .map((row) => row.bookingId);
  }
  const notExcluded =
    excludedBookingIds.length > 0 ? { bookingId: { notIn: excludedBookingIds } } : {};

  // DB aggregates per settled/monthly bucket; cash buckets are total − monthly.
  // Adjustment sums reduce to the same effective commission the finance
  // queue settles (admin settlement helpers), clamped per bucket.
  const ledgerBucket = async (settled: boolean, monthlyOnly: boolean) => {
    const result = await prisma.commissionLedger.aggregate({
      _sum: { grossPaisa: true, commissionPaisa: true },
      _count: { _all: true },
      where: {
        workerId: profile.id,
        isSettled: settled,
        ...notExcluded,
        ...(monthlyOnly ? { booking: { company: { billingMode: "MONTHLY" as const } } } : {}),
      },
    });
    return {
      grossPaisa: result._sum.grossPaisa ?? 0,
      commissionPaisa: result._sum.commissionPaisa ?? 0,
      count: result._count._all,
    };
  };

  const adjustmentBucket = async (settled: boolean, monthlyOnly: boolean) => {
    const result = await prisma.commissionAdjustment.aggregate({
      _sum: { amountPaisa: true },
      where: {
        workerId: profile.id,
        ...notExcluded,
        booking: {
          ledger: { is: { isSettled: settled } },
          ...(monthlyOnly ? { company: { billingMode: "MONTHLY" as const } } : {}),
        },
      },
    });
    return result._sum.amountPaisa ?? 0;
  };

  const [
    totalUnsettled,
    totalSettled,
    monthlyUnsettled,
    monthlySettled,
    adjTotalUnsettled,
    adjTotalSettled,
    adjMonthlyUnsettled,
    adjMonthlySettled,
    completedJobs,
  ] = await Promise.all([
    ledgerBucket(false, false),
    ledgerBucket(true, false),
    ledgerBucket(false, true),
    ledgerBucket(true, true),
    adjustmentBucket(false, false),
    adjustmentBucket(true, false),
    adjustmentBucket(false, true),
    adjustmentBucket(true, true),
    prisma.booking.count({ where: { workerId: profile.id, status: "COMPLETED" } }),
  ]);

  // Cash jobs: the pro collected the price, so they owe commission.
  const commissionDuePaisa = effectiveCommissionPaisa(
    totalUnsettled.commissionPaisa - monthlyUnsettled.commissionPaisa,
    adjTotalUnsettled - adjMonthlyUnsettled,
  );
  const commissionSettledPaisa = effectiveCommissionPaisa(
    totalSettled.commissionPaisa - monthlySettled.commissionPaisa,
    adjTotalSettled - adjMonthlySettled,
  );

  // Monthly company jobs: the platform collected, so it owes the pro net.
  const payoutDuePaisa = payoutNetPaisa(
    monthlyUnsettled.grossPaisa,
    monthlyUnsettled.commissionPaisa,
    adjMonthlyUnsettled,
  );
  const payoutPaidPaisa = payoutNetPaisa(
    monthlySettled.grossPaisa,
    monthlySettled.commissionPaisa,
    adjMonthlySettled,
  );

  const grossPaisa = totalUnsettled.grossPaisa + totalSettled.grossPaisa;
  const commissionPaisa =
    commissionDuePaisa +
    commissionSettledPaisa +
    effectiveCommissionPaisa(monthlyUnsettled.commissionPaisa, adjMonthlyUnsettled) +
    effectiveCommissionPaisa(monthlySettled.commissionPaisa, adjMonthlySettled);

  return {
    grossPaisa,
    commissionPaisa,
    netPaisa: grossPaisa - commissionPaisa,
    commissionDuePaisa,
    commissionSettledPaisa,
    payoutDuePaisa,
    payoutPaidPaisa,
    jobs: totalUnsettled.count + totalSettled.count,
    completedJobs,
  };
}
