import "server-only";
import type { PricingModel, QuoteStatus } from "@prisma/client";
import type {
  CreateQuoteInput,
  OfficeQuoteInput,
  QuoteDecisionInput,
} from "@/contracts/quotes";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit, type AuditAction } from "@/lib/audit";
import { getAdminSettings } from "@/features/admin/settings";
import { listAssignableWorkersFor } from "@/features/admin/bookings";
import { notifyUser } from "@/features/notifications/notifications";
import { notifyProAssigned } from "@/features/booking/notify";
import { generateCompletionCode, hashCompletionCode, sealCompletionCode } from "@/features/booking/code";
import { nextBookingNumber } from "@/features/booking/booking";
import { resolveBookableSlot } from "@/features/booking/slots";
import { scheduleReminders } from "@/features/booking/reminders";
import { sha256Hex } from "@/lib/crypto";
import { scrubPII } from "@/contracts/quotes";

export { scrubPII };

const QUOTE_PRICING: PricingModel[] = ["INSPECTION_QUOTE", "CUSTOM_QUOTE"];

function addressLine(address: {
  street: string;
  landmark: string | null;
  ward: number;
}): string {
  return [address.street, address.landmark, `Ward ${address.ward}`].filter(Boolean).join(", ");
}

async function notifyOffice(input: { href: string; title: string; body: string }): Promise<void> {
  const admins = await getPrisma().user.findMany({
    where: { isActive: true, roles: { some: { role: { in: ["ADMIN", "SUPERADMIN"] } } } },
    select: { id: true },
  });
  await Promise.all(
    admins.map((admin) =>
      notifyUser({
        userId: admin.id,
        type: "quote_update",
        title: input.title,
        body: input.body,
        href: input.href,
      }),
    ),
  );
}

export async function createQuoteRequest(input: {
  userId: string;
  payload: CreateQuoteInput;
  idempotencyKey?: string;
}): Promise<{ quoteId: string }> {
  const settings = await getAdminSettings();
  if (!settings.featureFlags.quotes) {
    throw new AppError("CONFLICT", "Quote requests are not open yet.", 503);
  }

  const prisma = getPrisma();
  const [address, service] = await Promise.all([
    prisma.address.findFirst({ where: { id: input.payload.addressId, userId: input.userId } }),
    prisma.service.findFirst({
      where: { slug: input.payload.serviceSlug, isActive: true },
      select: { id: true, name: true, pricingModel: true },
    }),
  ]);
  if (!address) {
    throw new AppError("VALIDATION", "Choose one of your saved addresses.", 422, {
      addressId: ["That address is not yours."],
    });
  }
  if (!service) throw new AppError("NOT_FOUND", "That service does not exist.", 404);
  if (!QUOTE_PRICING.includes(service.pricingModel)) {
    throw new AppError("VALIDATION", "This service is booked at a fixed price.", 422);
  }

  const slotStart = new Date(input.payload.slotStart);
  const slot = resolveBookableSlot(slotStart, new Date());
  if (!slot.ok) {
    throw new AppError("VALIDATION", slot.message, 422, { slotStart: [slot.message] });
  }

  // Idempotency-Key dedupe, mirroring the booking pattern (IdempotencyKey row
  // scoped by user + endpoint, replay returns the stored response).
  const idemKey = input.idempotencyKey?.trim() ?? "";
  const fingerprint = sha256Hex(JSON.stringify(input.payload));
  if (idemKey) {
    const replay = await prisma.idempotencyKey.findUnique({
      where: { userId_key: { userId: input.userId, key: idemKey } },
      select: { userId: true, requestHash: true, response: true },
    });
    if (replay) {
      if (replay.userId !== input.userId || replay.requestHash !== fingerprint) {
        throw new AppError("CONFLICT", "This request key was already used.", 409);
      }
      const stored = replay.response as { quoteId?: string } | null;
      if (!stored?.quoteId) throw new AppError("CONFLICT", "That request is still processing.", 409);
      return { quoteId: stored.quoteId };
    }
  }

  const quote = await prisma.$transaction(async (tx) => {
    const created = await tx.quoteRequest.create({
      data: {
        customerId: input.userId,
        serviceId: service.id,
        title: input.payload.title,
        description: input.payload.description,
        slotStart,
        slotEnd: slot.end,
        ward: address.ward,
        addressText: addressLine(address),
      },
      select: { id: true },
    });
    if (idemKey) {
      await tx.idempotencyKey.create({
        data: {
          key: idemKey,
          userId: input.userId,
          endpoint: "POST /api/v1/quotes",
          requestHash: fingerprint,
          response: { quoteId: created.id },
          expiresAt: new Date(Date.now() + 24 * 60 * 60_000),
        },
      });
    }
    return created;
  });

  await notifyOffice({
    href: `/admin/quotes`,
    title: "New quote request",
    body: `${service.name} in Ward ${address.ward}: ${input.payload.title}`,
  });

  return { quoteId: quote.id };
}

export type CustomerQuoteSummary = {
  id: string;
  title: string;
  serviceName: string;
  status: QuoteStatus;
  slotStart: string;
  slotEnd: string;
  proposalCount: number;
  createdAt: string;
};

export async function listCustomerQuotes(userId: string): Promise<CustomerQuoteSummary[]> {
  const rows = await getPrisma().quoteRequest.findMany({
    where: { customerId: userId },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      title: true,
      status: true,
      slotStart: true,
      slotEnd: true,
      createdAt: true,
      service: { select: { name: true } },
      _count: { select: { proposals: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    serviceName: row.service.name,
    status: row.status,
    slotStart: row.slotStart.toISOString(),
    slotEnd: row.slotEnd.toISOString(),
    proposalCount: row._count.proposals,
    createdAt: row.createdAt.toISOString(),
  }));
}

export type CustomerQuoteDetail = {
  id: string;
  title: string;
  description: string;
  status: QuoteStatus;
  slotStart: string;
  slotEnd: string;
  ward: number;
  addressText: string;
  serviceName: string;
  bookingId: string | null;
  proposals: {
    id: string;
    pricePaisa: number;
    scope: string;
    availability: string;
    status: string;
    createdAt: string;
    workerName: string;
    ratingAvg: number | null;
    ratingCount: number;
    completedJobs: number;
  }[];
};

export async function getCustomerQuote(
  quoteId: string,
  userId: string,
): Promise<CustomerQuoteDetail | null> {
  const row = await getPrisma().quoteRequest.findFirst({
    where: { id: quoteId, customerId: userId },
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
      slotStart: true,
      slotEnd: true,
      ward: true,
      addressText: true,
      bookingId: true,
      service: { select: { name: true } },
      proposals: {
        where: { status: { in: ["APPROVED", "ACCEPTED"] } },
        orderBy: { pricePaisa: "asc" },
        select: {
          id: true,
          pricePaisa: true,
          scope: true,
          availability: true,
          status: true,
          createdAt: true,
          worker: {
            select: {
              displayName: true,
              ratingAvg: true,
              ratingCount: true,
              completedJobs: true,
            },
          },
        },
      },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    slotStart: row.slotStart.toISOString(),
    slotEnd: row.slotEnd.toISOString(),
    ward: row.ward,
    addressText: row.addressText,
    serviceName: row.service.name,
    bookingId: row.bookingId,
    proposals: row.proposals.map((proposal) => ({
      id: proposal.id,
      pricePaisa: proposal.pricePaisa,
      scope: proposal.scope,
      availability: proposal.availability,
      status: proposal.status,
      createdAt: proposal.createdAt.toISOString(),
      workerName: proposal.worker.displayName,
      ratingAvg: proposal.worker.ratingAvg,
      ratingCount: proposal.worker.ratingCount,
      completedJobs: proposal.worker.completedJobs,
    })),
  };
}

export type OfficeQuoteRequest = {
  id: string;
  title: string;
  description: string;
  ward: number;
  addressText: string;
  slotStart: Date;
  slotEnd: Date;
  serviceId: string;
  serviceName: string;
  customerName: string;
  customerPhone: string;
  quotes: { pricePaisa: number; status: string }[];
};

/** Requests the office still has to price, with any quote already made on them. */
export async function listOpenQuoteRequests(): Promise<OfficeQuoteRequest[]> {
  const rows = await getPrisma().quoteRequest.findMany({
    where: { status: { in: ["OPEN", "QUOTED"] }, slotStart: { gt: new Date() } },
    orderBy: { createdAt: "asc" },
    take: 50,
    select: {
      id: true,
      title: true,
      description: true,
      ward: true,
      addressText: true,
      slotStart: true,
      slotEnd: true,
      serviceId: true,
      service: { select: { name: true } },
      customer: { select: { name: true, phone: true } },
      proposals: { orderBy: { createdAt: "asc" }, select: { pricePaisa: true, status: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    ward: row.ward,
    addressText: row.addressText,
    slotStart: row.slotStart,
    slotEnd: row.slotEnd,
    serviceId: row.serviceId,
    serviceName: row.service.name,
    customerName: row.customer.name,
    customerPhone: row.customer.phone,
    quotes: row.proposals,
  }));
}

/**
 * The office prices a request and names the pro who would do the job. Pros
 * never submit prices. Above the threshold, or implausibly low against the
 * service base, the quote waits for an admin decision (PENDING).
 */
export async function submitOfficeQuote(input: {
  adminUserId: string;
  quoteId: string;
  payload: OfficeQuoteInput;
}): Promise<{ proposalId: string; status: "PENDING" | "APPROVED" }> {
  const settings = await getAdminSettings();
  if (!settings.featureFlags.quotes) {
    throw new AppError("CONFLICT", "Quote requests are not open yet.", 503);
  }

  const prisma = getPrisma();
  const worker = await prisma.workerProfile.findUnique({
    where: { id: input.payload.workerId },
    select: {
      id: true,
      userId: true,
      verificationState: true,
      isActive: true,
      user: { select: { isActive: true } },
    },
  });
  if (!worker || !worker.isActive || !worker.user.isActive || worker.verificationState !== "VERIFIED") {
    throw new AppError("VALIDATION", "Choose a verified pro.", 422, {
      workerId: ["Choose a verified pro."],
    });
  }

  const quote = await prisma.quoteRequest.findUnique({
    where: { id: input.quoteId },
    select: {
      id: true,
      customerId: true,
      serviceId: true,
      title: true,
      status: true,
      slotStart: true,
      slotEnd: true,
      service: { select: { name: true, basePricePaisa: true, pricingModel: true } },
    },
  });
  if (!quote) throw new AppError("NOT_FOUND", "That quote request does not exist.", 404);
  if (worker.userId === quote.customerId) {
    throw new AppError("VALIDATION", "Choose a different pro for this request.", 422, {
      workerId: ["That pro is the customer on this request."],
    });
  }
  if (quote.status !== "OPEN" && quote.status !== "QUOTED") {
    throw new AppError("CONFLICT", "That request is closed.", 409);
  }

  const offersService = await prisma.workerService.findUnique({
    where: { workerId_serviceId: { workerId: worker.id, serviceId: quote.serviceId } },
    select: { id: true },
  });
  if (!offersService) {
    throw new AppError("VALIDATION", "That pro does not offer this service.", 422, {
      workerId: ["That pro does not offer this service."],
    });
  }

  // Same availability rules as assignment, for the requested time.
  const slotFree = (
    await listAssignableWorkersFor([
      { id: quote.id, serviceId: quote.serviceId, slotStart: quote.slotStart, slotEnd: quote.slotEnd },
    ])
  )
    .get(quote.id)
    ?.find((row) => row.id === worker.id)?.available;
  if (!slotFree) {
    throw new AppError("CONFLICT", "That pro is not free for the requested time.", 409);
  }

  // Office review floor: above the settings threshold, or implausibly below
  // half the service base price when a FIXED base is known. PENDING is the
  // existing review flag — no new field needed.
  const belowPlausible =
    quote.service.pricingModel === "FIXED" &&
    quote.service.basePricePaisa > 0 &&
    input.payload.pricePaisa < Math.floor(quote.service.basePricePaisa / 2);
  const status =
    input.payload.pricePaisa > settings.quoteThresholdPaisa || belowPlausible
      ? "PENDING"
      : "APPROVED";
  let proposal: { id: string };
  try {
    proposal = await prisma.$transaction(async (tx) => {
      const created = await tx.quoteProposal.create({
        data: {
          quoteRequestId: quote.id,
          workerId: worker.id,
          pricePaisa: input.payload.pricePaisa,
          scope: input.payload.scope,
          availability: input.payload.availability,
          status,
        },
        select: { id: true },
      });
      // Conditional claim: a cancelled/accepted request can never resurrect.
      const claimed = await tx.quoteRequest.updateMany({
        where: { id: quote.id, status: { in: ["OPEN", "QUOTED"] } },
        data: { status: "QUOTED" },
      });
      if (claimed.count !== 1) {
        throw new AppError("CONFLICT", "That request is closed.", 409);
      }
      await writeAudit(tx, {
        actorUserId: input.adminUserId,
        action: "QUOTE_PRICE",
        entityType: "quote_request",
        entityId: quote.id,
        metadata: { pricePaisa: input.payload.pricePaisa, status },
      });
      return created;
    });
  } catch (error) {
    // Unique (quote, worker): a double-tap prices twice. The first row wins.
    if ((error as { code?: string }).code === "P2002") {
      throw new AppError("CONFLICT", "That pro already has a quote on this request.", 409);
    }
    throw error;
  }

  if (status === "PENDING") {
    await notifyOffice({
      href: "/admin/quotes",
      title: "Quote needs approval",
      body: `${quote.service.name}: a quote is above the threshold.`,
    });
  } else {
    await notifyUser({
      userId: quote.customerId,
      type: "quote_update",
      title: "Your quote is ready",
      body: `${quote.title}: the office has priced your request. Review it to book.`,
      href: `/quotes/${quote.id}`,
    });
  }

  return { proposalId: proposal.id, status };
}

export type PendingQuoteProposal = {
  id: string;
  pricePaisa: number;
  scope: string;
  availability: string;
  createdAt: string;
  workerName: string;
  requestId: string;
  requestTitle: string;
  serviceName: string;
  customerName: string;
};

export async function listPendingQuoteProposals(): Promise<PendingQuoteProposal[]> {
  const rows = await getPrisma().quoteProposal.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: 50,
    select: {
      id: true,
      pricePaisa: true,
      scope: true,
      availability: true,
      createdAt: true,
      worker: { select: { displayName: true } },
      quoteRequest: {
        select: {
          id: true,
          title: true,
          customer: { select: { name: true } },
          service: { select: { name: true } },
        },
      },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    pricePaisa: row.pricePaisa,
    scope: row.scope,
    availability: row.availability,
    createdAt: row.createdAt.toISOString(),
    workerName: row.worker.displayName,
    requestId: row.quoteRequest.id,
    requestTitle: row.quoteRequest.title,
    serviceName: row.quoteRequest.service.name,
    customerName: row.quoteRequest.customer.name,
  }));
}

export async function decideQuoteProposal(input: {
  actorUserId: string;
  proposalId: string;
  payload: QuoteDecisionInput;
}): Promise<{ status: "APPROVED" | "REJECTED" }> {
  const prisma = getPrisma();
  const proposal = await prisma.quoteProposal.findUnique({
    where: { id: input.proposalId },
    select: {
      id: true,
      status: true,
      quoteRequestId: true,
      worker: { select: { userId: true } },
      quoteRequest: {
        select: {
          id: true,
          title: true,
          customerId: true,
          service: { select: { name: true } },
        },
      },
    },
  });
  if (!proposal) throw new AppError("NOT_FOUND", "That proposal does not exist.", 404);
  if (proposal.status !== "PENDING") {
    throw new AppError("CONFLICT", "That proposal was already decided.", 409);
  }

  const approve = input.payload.action === "approve";
  // Single tx: conditional PENDING claim + audit. Notify only after the win.
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.quoteProposal.updateMany({
      where: { id: proposal.id, status: "PENDING" },
      data: {
        status: approve ? "APPROVED" : "REJECTED",
        approvedByUserId: input.actorUserId,
      },
    });
    if (claimed.count !== 1) {
      throw new AppError("CONFLICT", "That proposal was already decided.", 409);
    }
    await writeAudit(tx, {
      actorUserId: input.actorUserId,
      action: "QUOTE_PROPOSAL_DECIDE",
      entityType: "quote_proposal",
      entityId: proposal.id,
      reason: input.payload.note ?? null,
      metadata: { decision: approve ? "approved" : "rejected" },
    });
  });

  if (approve) {
    await notifyUser({
      userId: proposal.quoteRequest.customerId,
      type: "quote_update",
      title: "A pro quoted your request",
      body: `${proposal.quoteRequest.title}: a quote is ready to review.`,
      href: `/quotes/${proposal.quoteRequest.id}`,
    });
  } else {
    await notifyUser({
      userId: proposal.worker.userId,
      type: "quote_update",
      title: "Quote declined",
      body: `${proposal.quoteRequest.title}: the office declined this quote.`,
      href: "/worker/jobs",
    });
  }

  return { status: approve ? "APPROVED" : "REJECTED" };
}

const BUSY_STATUSES = [
  "AWAITING_WORKER",
  "CONFIRMED",
  "EN_ROUTE",
  "IN_PROGRESS",
  "AWAITING_CONFIRMATION",
  "COMPLETED",
  "DISPUTED",
] as const;

export async function acceptQuoteProposal(input: {
  userId: string;
  quoteId: string;
  proposalId: string;
}): Promise<{ bookingId: string; bookingNo: string }> {
  const prisma = getPrisma();
  const quote = await prisma.quoteRequest.findFirst({
    where: { id: input.quoteId, customerId: input.userId },
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
      slotStart: true,
      slotEnd: true,
      ward: true,
      addressText: true,
      serviceId: true,
      customer: { select: { phone: true } },
      service: { select: { name: true, category: { select: { commissionBps: true } } } },
    },
  });
  if (!quote) throw new AppError("NOT_FOUND", "That quote request does not exist.", 404);
  if (quote.status === "ACCEPTED") {
    throw new AppError("CONFLICT", "You already accepted a quote for this request.", 409);
  }
  if (quote.status === "CANCELLED") {
    throw new AppError("CONFLICT", "That request was cancelled.", 409);
  }

  const proposal = await prisma.quoteProposal.findFirst({
    where: { id: input.proposalId, quoteRequestId: quote.id },
    select: {
      id: true,
      pricePaisa: true,
      scope: true,
      status: true,
      workerId: true,
      worker: { select: { userId: true, user: { select: { phone: true } } } },
    },
  });
  if (!proposal) throw new AppError("NOT_FOUND", "That quote does not exist.", 404);
  if (proposal.status !== "APPROVED") {
    throw new AppError("CONFLICT", "That quote is not ready to accept.", 409);
  }

  const slot = resolveBookableSlot(quote.slotStart, new Date());
  if (!slot.ok) {
    throw new AppError("CONFLICT", "That time has passed. Ask the office for a new time.", 422);
  }

  const completionCode = generateCompletionCode();
  const settings = await getAdminSettings();
  const commissionBps = quote.service.category.commissionBps ?? settings.commissionBps;

  const created = await prisma.$transaction(async (tx) => {
    const claimedProposal = await tx.quoteProposal.updateMany({
      where: { id: proposal.id, status: "APPROVED" },
      data: { status: "ACCEPTED" },
    });
    if (claimedProposal.count !== 1) {
      throw new AppError("CONFLICT", "That quote was just taken.", 409);
    }
    const claimedQuote = await tx.quoteRequest.updateMany({
      where: { id: quote.id, status: { in: ["OPEN", "QUOTED"] } },
      data: { status: "ACCEPTED" },
    });
    if (claimedQuote.count !== 1) {
      throw new AppError("CONFLICT", "That request was already decided.", 409);
    }
    await tx.quoteProposal.updateMany({
      where: { quoteRequestId: quote.id, id: { not: proposal.id }, status: { in: ["PENDING", "APPROVED"] } },
      data: { status: "REJECTED" },
    });

    // After the claims, inside the same tx: lock both user rows (id order
    // avoids deadlock), recheck worker eligibility and the calendar clash.
    const lockIds = [input.userId, proposal.worker.userId].sort();
    await tx.$queryRaw`SELECT id FROM users WHERE id IN (${lockIds[0] ?? ""}, ${lockIds[1] ?? ""}) ORDER BY id FOR UPDATE`;
    const worker = await tx.workerProfile.findUnique({
      where: { id: proposal.workerId },
      select: { isActive: true, verificationState: true },
    });
    const offers = worker
      ? await tx.workerService.findUnique({
          where: { workerId_serviceId: { workerId: proposal.workerId, serviceId: quote.serviceId } },
          select: { id: true },
        })
      : null;
    if (!worker?.isActive || worker.verificationState !== "VERIFIED" || !offers) {
      throw new AppError("CONFLICT", "That pro is no longer available for this job.", 409);
    }
    const clash = await tx.booking.findFirst({
      where: {
        status: { in: [...BUSY_STATUSES] },
        slotStart: { lt: quote.slotEnd },
        slotEnd: { gt: quote.slotStart },
        OR: [{ customerId: input.userId }, { workerId: proposal.workerId }],
      },
      select: { bookingNo: true },
    });
    if (clash) {
      throw new AppError("CONFLICT", "That time is no longer free. Ask the office for a new time.", 422);
    }

    const bookingNo = await nextBookingNumber(tx);
    const customerNote = [quote.title, quote.description, proposal.scope ? `Scope: ${proposal.scope}` : null]
      .filter((part): part is string => Boolean(part))
      .join("\n");
    const booking = await tx.booking.create({
      data: {
        bookingNo,
        customerId: input.userId,
        serviceId: quote.serviceId,
        workerId: proposal.workerId,
        addressText: quote.addressText,
        ward: quote.ward,
        slotStart: quote.slotStart,
        slotEnd: quote.slotEnd,
        status: "CONFIRMED",
        estimatePaisa: proposal.pricePaisa,
        commissionBps,
        paymentMethod: "CASH",
        completionCodeHash: hashCompletionCode(completionCode),
        completionCodeEnc: sealCompletionCode(completionCode),
        customerNote,
        assignedAt: new Date(),
        events: {
          create: [
            { type: "CREATED", actorUserId: input.userId, note: "From an accepted quote" },
            { type: "ASSIGNED", actorUserId: input.userId, note: proposal.workerId },
          ],
        },
      },
      select: { id: true, bookingNo: true },
    });
    await tx.quoteRequest.update({
      where: { id: quote.id },
      data: { bookingId: booking.id },
    });
    // Money moves on accept: the fixed price becomes the booking estimate.
    await writeAudit(tx, {
      actorUserId: input.userId,
      action: "QUOTE_ACCEPT" as AuditAction,
      entityType: "booking",
      entityId: booking.id,
      metadata: { quoteId: quote.id, proposalId: proposal.id, pricePaisa: proposal.pricePaisa },
    });
    return booking;
  });

  await notifyProAssigned({
    workerUserId: proposal.worker.userId,
    workerPhone: proposal.worker.user.phone,
    bookingId: created.id,
    bookingNo: created.bookingNo,
    serviceName: quote.service.name,
    slotStart: quote.slotStart,
    slotEnd: quote.slotEnd,
  });
  await scheduleReminders({
    bookingId: created.id,
    bookingNo: created.bookingNo,
    serviceName: quote.service.name,
    phone: quote.customer.phone,
    slotStart: quote.slotStart,
    slotEnd: quote.slotEnd,
  });

  return { bookingId: created.id, bookingNo: created.bookingNo };
}

/** Customer cancels their own open request; pending quotes die with it. */
export async function cancelQuoteRequest(input: {
  userId: string;
  quoteId: string;
}): Promise<void> {
  const prisma = getPrisma();
  const result = await prisma.$transaction(async (tx) => {
    const quote = await tx.quoteRequest.findFirst({
      where: { id: input.quoteId, customerId: input.userId },
      select: {
        id: true,
        title: true,
        status: true,
        service: { select: { name: true } },
      },
    });
    if (!quote) throw new AppError("NOT_FOUND", "That quote request does not exist.", 404);
    if (quote.status === "CANCELLED") {
      throw new AppError("CONFLICT", "That request is already cancelled.", 409);
    }
    if (quote.status === "ACCEPTED") {
      throw new AppError("CONFLICT", "That request became a booking. Cancel the booking instead.", 409);
    }
    await tx.quoteProposal.updateMany({
      where: { quoteRequestId: quote.id, status: { in: ["PENDING", "APPROVED"] } },
      data: { status: "REJECTED" },
    });
    const claimed = await tx.quoteRequest.updateMany({
      where: { id: quote.id, status: { in: ["OPEN", "QUOTED"] } },
      data: { status: "CANCELLED" },
    });
    if (claimed.count !== 1) {
      throw new AppError("CONFLICT", "That request was already decided.", 409);
    }
    return quote;
  });

  await notifyOffice({
    href: "/admin/quotes",
    title: "Quote request cancelled",
    body: `${result.service.name}: the customer cancelled “${result.title}”.`,
  });
}
