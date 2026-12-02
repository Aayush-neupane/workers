import "server-only";
import type { DocumentKind, Role, VerificationState } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { randomToken, sha256Hex } from "@/lib/crypto";
import { getSmsDriver } from "@/lib/sms";
import { appOrigin } from "@/lib/api";
import { createLogger } from "@/lib/logger";
import {
  ALLOWED_UPLOAD_TYPES,
  MAX_UPLOAD_BYTES,
  createUploadTicket,
  documentKey,
  signedReadUrl,
} from "@/lib/storage";
import { isValidAvailabilityRow, type AvailabilityRow } from "./availability";

const logger = createLogger();
export const INVITE_DAYS = 7;

/** Kept out of the component so render stays pure. */
export function inviteExpired(expiresAt: Date): boolean {
  return expiresAt.getTime() <= Date.now();
}

export type DocumentView = {
  id: string;
  kind: DocumentKind;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  url: string | null;
};

export type WorkerOnboardingView = {
  profileId: string;
  displayName: string;
  state: VerificationState;
  isActive: boolean;
  submittedAt: string | null;
  verifiedAt: string | null;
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
  serviceSlug: string;
}): Promise<{ token: string; expiresAt: Date; path: string }> {
  const prisma = getPrisma();
  const service = await prisma.service.findFirst({
    where: { slug: input.serviceSlug, isActive: true },
    select: { id: true, name: true },
  });
  if (!service) throw new AppError("NOT_FOUND", "That service does not exist.", 404);

  const token = randomToken(24);
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60_000);

  await prisma.workerInvite.create({
    data: {
      phone: input.phone,
      name: input.name,
      serviceId: service.id,
      tokenHash: sha256Hex(token),
      expiresAt,
      createdByUserId: input.adminUserId,
    },
  });

  const path = `/worker/join/${token}`;
  try {
    await getSmsDriver().send({
      to: input.phone,
      body: `Sajilo Damak: ${input.name}, you are invited to join as a verified pro. Open ${appOrigin()}${path} within 7 days to finish your profile.`,
    });
  } catch (error) {
    logger.error("worker.invite_sms_failed", { error });
  }

  return { token, expiresAt, path };
}

export async function acceptWorkerInvite(input: {
  userId: string;
  phone: string;
  token: string;
}): Promise<void> {
  const prisma = getPrisma();

  await prisma.$transaction(async (tx) => {
    const invite = await tx.workerInvite.findUnique({
      where: { tokenHash: sha256Hex(input.token) },
      select: {
        id: true,
        phone: true,
        name: true,
        serviceId: true,
        expiresAt: true,
        acceptedAt: true,
      },
    });

    if (!invite) throw new AppError("NOT_FOUND", "That invite link is not valid.", 404);
    if (invite.acceptedAt) throw new AppError("CONFLICT", "This invite was already used.", 409);
    if (invite.expiresAt.getTime() <= Date.now()) {
      throw new AppError("CONFLICT", "This invite has expired. Ask the office for a new one.", 409);
    }
    if (invite.phone !== input.phone) {
      throw new AppError("FORBIDDEN", "Sign in with the phone number this invite was sent to.", 403);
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

    await tx.workerService.upsert({
      where: { workerId_serviceId: { workerId: profile.id, serviceId: invite.serviceId } },
      update: {},
      create: { workerId: profile.id, serviceId: invite.serviceId },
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
  });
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

  const canSubmit =
    profile.verificationState === "AWAITING_DOCUMENTS" &&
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
    reviewNote: profile.reviewNote,
    payoutMethod: profile.payoutMethod,
    payoutAccountName: profile.payoutAccountName,
    payoutAccountNoMasked: maskAccount(profile.payoutAccountNo),
    documents: profile.documents.map((doc) => ({
      id: doc.id,
      kind: doc.kind,
      contentType: doc.contentType,
      sizeBytes: doc.sizeBytes,
      uploadedAt: doc.uploadedAt.toISOString(),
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
    select: { id: true },
  });
  if (!profile) throw new AppError("FORBIDDEN", "Only invited pros have a worker profile.", 403);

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
  if (profile.verificationState === "VERIFIED" || profile.verificationState === "UNDER_REVIEW") {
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

/** Marks the profile ready for the verification officer. */
export async function submitForReview(userId: string): Promise<void> {
  const prisma = getPrisma();
  const view = await getWorkerOnboarding(userId);
  if (!view) throw new AppError("FORBIDDEN", "Only invited pros can submit a profile.", 403);
  if (view.state !== "AWAITING_DOCUMENTS") {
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
  const rows = await prisma.workerProfile.findMany({
    where: { verificationState: { in: ["UNDER_REVIEW", "REJECTED"] } },
    orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }],
    select: { id: true, userId: true, displayName: true, user: { select: { phone: true, name: true } } },
  });

  const items: VerificationQueueItem[] = [];
  for (const row of rows) {
    const view = await getWorkerOnboarding(row.userId);
    if (!view) continue;
    items.push({
      ...view,
      workerId: row.id,
      phone: row.user.phone,
      name: row.user.name || row.displayName,
      services: view.services,
    });
  }
  return items;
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
          reviewNote: input.note ?? null,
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
          reviewNote: input.note ?? "Documents did not pass verification.",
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
    select: { id: true },
  });
  if (!profile) throw new AppError("FORBIDDEN", "Only pros have availability.", 403);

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
    select: { grossPaisa: true, commissionPaisa: true, isSettled: true },
  });

  const grossPaisa = rows.reduce((total, row) => total + row.grossPaisa, 0);
  const commissionPaisa = rows.reduce((total, row) => total + row.commissionPaisa, 0);
  const commissionDuePaisa = rows
    .filter((row) => !row.isSettled)
    .reduce((total, row) => total + row.commissionPaisa, 0);
  const commissionSettledPaisa = rows
    .filter((row) => row.isSettled)
    .reduce((total, row) => total + row.commissionPaisa, 0);

  return {
    grossPaisa,
    commissionPaisa,
    netPaisa: grossPaisa - commissionPaisa,
    commissionDuePaisa,
    commissionSettledPaisa,
    jobs: rows.length,
  };
}

/** Roles a verification officer needs; support/office also qualify. */
export function isVerificationRole(roles: Role[]): boolean {
  return roles.some((role) => ["VERIFICATION", "ADMIN", "SUPERADMIN"].includes(role));
}
