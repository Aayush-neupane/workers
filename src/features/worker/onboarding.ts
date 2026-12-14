import "server-only";
import { randomInt } from "node:crypto";
import type { DocumentKind, DocumentStatus, VerificationState } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { sha256Hex } from "@/lib/crypto";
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
    const invite = await tx.workerInvite.create({
      data: {
        phone: input.phone,
        name: input.name,
        categoryId: category.id,
        codeHash: sha256Hex(code),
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
      where: { codeHash: sha256Hex(input.code) },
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

    const services = await tx.service.findMany({
      where: { categoryId: invite.categoryId, isActive: true },
      select: { id: true },
    });
    if (services.length === 0) {
      throw new AppError("CONFLICT", "That category has no active services yet. Ask the office.", 409);
    }

    const existing = await tx.workerProfile.findUnique({
      where: { userId: input.userId },
      select: { id: true },
    });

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

    await tx.userRole.upsert({
      where: { userId_role: { userId: input.userId, role: "WORKER" } },
      update: {},
      create: { userId: input.userId, role: "WORKER" },
    });

    await tx.workerInvite.update({
      where: { id: invite.id },
      data: { acceptedAt: new Date(), workerId: profile.id },
    });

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
      uploadedAt: Date;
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
    profile.documents.length > 0 &&
    Boolean(profile.payoutAccountNo) &&
    Boolean(profile.payoutMethod) &&
    profile.availability.length > 0;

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
    documents: profile.documents.map((doc) => ({
      id: doc.id,
      kind: doc.kind,
      status: doc.status,
      note: doc.note,
      contentType: doc.contentType,
      sizeBytes: doc.sizeBytes,
      uploadedAt: doc.uploadedAt.toISOString(),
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

/** States where the pro must not edit profile, availability or documents. */
const LOCKED_STATES: VerificationState[] = ["UNDER_REVIEW", "VERIFIED", "SUSPENDED"];

function assertEditable(state: VerificationState, what: string): void {
  if (LOCKED_STATES.includes(state)) {
    throw new AppError("CONFLICT", `${what} is locked while your profile is under review.`, 409);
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
    select: { id: true, verificationState: true },
  });
  if (!profile) throw new AppError("FORBIDDEN", "Only invited pros have a worker profile.", 403);
  assertEditable(profile.verificationState, "Profile details");

  await prisma.workerProfile.update({
    where: { id: profile.id },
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

  const profile = await prisma.workerProfile.findUnique({
    where: { userId: input.userId },
    select: { id: true, verificationState: true },
  });
  if (!profile) throw new AppError("FORBIDDEN", "Only invited pros can upload documents.", 403);
  if (
    profile.verificationState === "VERIFIED" ||
    profile.verificationState === "UNDER_REVIEW" ||
    profile.verificationState === "SUSPENDED"
  ) {
    throw new AppError("CONFLICT", "Documents are locked while your profile is being reviewed.", 409);
  }

  const key = documentKey(profile.id, input.kind);
  const ticket = createUploadTicket({ key, contentType: input.contentType, sizeBytes: input.sizeBytes });

  const document = await prisma.workerDocument.create({
    data: {
      workerId: profile.id,
      kind: input.kind,
      storageKey: key,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
    },
    select: { id: true },
  });

  const encodedKey = key.split("/").map(encodeURIComponent).join("/");
  return {
    documentId: document.id,
    uploadUrl: `/api/v1/uploads/${encodedKey}?token=${encodeURIComponent(ticket.token)}`,
    method: "PUT",
  };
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
  const profile = await prisma.workerProfile.findUnique({
    where: { id: input.workerId },
    select: { id: true },
  });
  if (!profile) throw new AppError("NOT_FOUND", "That pro does not exist.", 404);

  const key = documentKey(profile.id, input.kind);
  const ticket = createUploadTicket({ key, contentType: input.contentType, sizeBytes: input.sizeBytes });

  const document = await prisma.$transaction(async (tx) => {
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
    return created;
  });

  const encodedKey = key.split("/").map(encodeURIComponent).join("/");
  return {
    documentId: document.id,
    uploadUrl: `/api/v1/uploads/${encodedKey}?token=${encodeURIComponent(ticket.token)}`,
    method: "PUT",
  };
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

    await tx.workerDocument.update({
      where: { id: document.id },
      data: {
        status: input.decision === "approve" ? "VERIFIED" : "REJECTED",
        verifiedByUserId: input.actorUserId,
        verifiedAt: new Date(),
        note: input.note ?? null,
      },
    });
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
  const view = await getWorkerOnboarding(userId);
  if (!view) throw new AppError("FORBIDDEN", "Only invited pros can submit a profile.", 403);
  if (view.state !== "AWAITING_DOCUMENTS" && view.state !== "REJECTED") {
    throw new AppError("CONFLICT", "This profile is already with the verification team.", 409);
  }
  if (!view.canSubmit) {
    throw new AppError(
      "VALIDATION",
      "Add a document, a payout account and your availability before submitting.",
      422,
    );
  }

  await prisma.workerProfile.update({
    where: { id: view.profileId },
    data: { verificationState: "UNDER_REVIEW", submittedAt: new Date() },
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
      select: { id: true, userId: true, verificationState: true, submittedAt: true },
    });
    if (!worker) throw new AppError("NOT_FOUND", "That pro does not exist.", 404);
    if (worker.verificationState !== "UNDER_REVIEW") {
      throw new AppError("CONFLICT", "Only submitted profiles can be reviewed.", 409);
    }

    if (input.decision === "approve") {
      await tx.workerProfile.update({
        where: { id: worker.id },
        data: {
          verificationState: "VERIFIED",
          isActive: true,
          verifiedAt: new Date(),
          verifiedByUserId: input.reviewerId,
          reviewNote: input.note ?? null,
        },
      });
      await tx.workerDocument.updateMany({
        where: { workerId: worker.id, status: "PENDING" },
        data: {
          status: "VERIFIED",
          verifiedByUserId: input.reviewerId,
          verifiedAt: new Date(),
        },
      });
      await tx.userRole.upsert({
        where: { userId_role: { userId: worker.userId, role: "WORKER" } },
        update: {},
        create: { userId: worker.userId, role: "WORKER" },
      });
    } else {
      await tx.workerProfile.update({
        where: { id: worker.id },
        data: {
          verificationState: "REJECTED",
          isActive: false,
          verifiedByUserId: input.reviewerId,
          reviewNote: input.note ?? "Documents did not pass verification.",
        },
      });
      await tx.workerDocument.updateMany({
        where: { workerId: worker.id, status: "PENDING" },
        data: {
          status: "REJECTED",
          verifiedByUserId: input.reviewerId,
          verifiedAt: new Date(),
          note: input.note ?? "Documents did not pass verification.",
        },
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

  const profile = await prisma.workerProfile.findUnique({
    where: { userId },
    select: { id: true, verificationState: true },
  });
  if (!profile) throw new AppError("FORBIDDEN", "Only pros have availability.", 403);
  assertEditable(profile.verificationState, "Availability");

  await prisma.$transaction(async (tx) => {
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
};

export async function getWorkerEarnings(userId: string): Promise<EarningsView | null> {
  const prisma = getPrisma();
  const profile = await prisma.workerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (!profile) return null;

  const rows = await prisma.commissionLedger.findMany({
    where: { workerId: profile.id },
    select: {
      bookingId: true,
      grossPaisa: true,
      commissionPaisa: true,
      isSettled: true,
      booking: { select: { company: { select: { billingMode: true } } } },
    },
  });

  // Refund adjustments reduce what the pro owes; show the same effective
  // commission the finance queue settles.
  const adjustments = await prisma.commissionAdjustment.groupBy({
    by: ["bookingId"],
    where: { bookingId: { in: rows.map((row) => row.bookingId) } },
    _sum: { amountPaisa: true },
  });
  const adjustmentByBooking = new Map(
    adjustments.map((row) => [row.bookingId, row._sum.amountPaisa ?? 0]),
  );
  const effective = rows.map((row) => ({
    ...row,
    commissionPaisa: Math.max(
      0,
      row.commissionPaisa + (adjustmentByBooking.get(row.bookingId) ?? 0),
    ),
  }));

  const grossPaisa = effective.reduce((total, row) => total + row.grossPaisa, 0);
  const commissionPaisa = effective.reduce((total, row) => total + row.commissionPaisa, 0);
  const isMonthly = (row: (typeof effective)[number]) =>
    row.booking.company?.billingMode === "MONTHLY";

  // Cash jobs: the pro collected the price, so they owe commission.
  const commissionDuePaisa = effective
    .filter((row) => !row.isSettled && !isMonthly(row))
    .reduce((total, row) => total + row.commissionPaisa, 0);
  const commissionSettledPaisa = effective
    .filter((row) => row.isSettled && !isMonthly(row))
    .reduce((total, row) => total + row.commissionPaisa, 0);

  // Monthly company jobs: the platform collected, so it owes the pro net.
  const payoutDuePaisa = effective
    .filter((row) => !row.isSettled && isMonthly(row))
    .reduce((total, row) => total + row.grossPaisa - row.commissionPaisa, 0);
  const payoutPaidPaisa = effective
    .filter((row) => row.isSettled && isMonthly(row))
    .reduce((total, row) => total + row.grossPaisa - row.commissionPaisa, 0);

  return {
    grossPaisa,
    commissionPaisa,
    netPaisa: grossPaisa - commissionPaisa,
    commissionDuePaisa,
    commissionSettledPaisa,
    payoutDuePaisa,
    payoutPaidPaisa,
    jobs: rows.length,
  };
}
