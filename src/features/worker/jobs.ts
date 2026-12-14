import "server-only";
import type { BookingStatus } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { nepalDateKey } from "@/lib/time";
import { canReviewBooking } from "@/features/reviews/rules";
import { offerNext } from "@/features/booking/dispatch";

export type WorkerJobView = {
  id: string;
  bookingNo: string;
  status: BookingStatus;
  slotStart: string;
  slotEnd: string;
  serviceName: string;
  serviceSlug: string;
  ward: number;
  addressText: string | null;
  customerNote: string | null;
  customerPhone: string | null;
  company: { name: string; billingMode: "CASH" | "MONTHLY" } | null;
  estimatePaisa: number;
  commissionPaisa: number;
  payoutPaisa: number;
  offerExpiresAt: string | null;
  offerId: string | null;
  nextAction: "accept" | "en_route" | "start" | "finish" | "complete" | null;
  canRequestReview: boolean;
  parts: {
    id: string;
    name: string;
    amountPaisa: number;
    status: "REQUESTED" | "APPROVED" | "DECLINED";
    createdAt: string;
  }[];
};

function commissionOf(estimatePaisa: number, commissionBps: number): number {
  return Math.round((estimatePaisa * commissionBps) / 10_000);
}

export async function getWorkerProfile(userId: string) {
  return getPrisma().workerProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      displayName: true,
      verificationState: true,
      isActive: true,
      ratingAvg: true,
      ratingCount: true,
      completedJobs: true,
    },
  });
}

const ACTIVE_JOB_STATUSES: BookingStatus[] = [
  "CONFIRMED",
  "EN_ROUTE",
  "IN_PROGRESS",
  "AWAITING_CONFIRMATION",
];

const eventSelect = {
  id: true,
  bookingNo: true,
  status: true,
  slotStart: true,
  slotEnd: true,
  ward: true,
  addressText: true,
  customerNote: true,
  estimatePaisa: true,
  discountPaisa: true,
  commissionBps: true,
  completedAt: true,
  review: { select: { id: true } },
  service: { select: { name: true, slug: true } },
  customer: { select: { phone: true } },
  company: { select: { name: true, billingMode: true } },
  parts: {
    orderBy: { createdAt: "asc" as const },
    select: { id: true, name: true, amountPaisa: true, status: true, createdAt: true },
  },
} as const;

function nextActionFor(status: BookingStatus): WorkerJobView["nextAction"] {
  switch (status) {
    case "CONFIRMED":
      return "en_route";
    case "EN_ROUTE":
      return "start";
    case "IN_PROGRESS":
      return "finish";
    case "AWAITING_CONFIRMATION":
      return "complete";
    default:
      return null;
  }
}

function canDoActiveWork(profile: {
  verificationState: string;
  isActive: boolean;
}): boolean {
  return profile.verificationState === "VERIFIED" && profile.isActive;
}

export async function listWorkerJobs(userId: string): Promise<{
  profile: Awaited<ReturnType<typeof getWorkerProfile>>;
  offers: WorkerJobView[];
  today: WorkerJobView[];
  upcoming: WorkerJobView[];
  history: WorkerJobView[];
}> {
  const prisma = getPrisma();
  const profile = await getWorkerProfile(userId);
  if (!profile) {
    return { profile: null, offers: [], today: [], upcoming: [], history: [] };
  }

  const canWork = canDoActiveWork(profile);

  const offers = canWork
    ? await prisma.bookingOffer.findMany({
        where: {
          workerId: profile.id,
          status: "OFFERED",
          expiresAt: { gt: new Date() },
          booking: { status: "AWAITING_WORKER" },
        },
        orderBy: { expiresAt: "asc" },
        select: { id: true, expiresAt: true, booking: { select: eventSelect } },
      })
    : [];

  // Active work is queried apart from history so the history cap can never
  // push an open job out of the queue.
  const activeJobs = await prisma.booking.findMany({
    where: { workerId: profile.id, status: { in: ACTIVE_JOB_STATUSES } },
    orderBy: { slotStart: "asc" },
    select: eventSelect,
  });
  const historyJobs = await prisma.booking.findMany({
    where: {
      workerId: profile.id,
      status: { in: ["COMPLETED", "CANCELLED", "NO_SHOW"] },
    },
    orderBy: { slotStart: "desc" },
    take: 60,
    select: eventSelect,
  });

  const todayKey = nepalDateKey(new Date());
  const today: WorkerJobView[] = [];
  const upcoming: WorkerJobView[] = [];

  for (const job of activeJobs) {
    const view = toJobView(job, { canAct: canWork });
    // Past-slot active jobs are overdue, shown with today's queue.
    if (nepalDateKey(job.slotStart) <= todayKey) today.push(view);
    else upcoming.push(view);
  }

  return {
    profile,
    offers: offers.map((offer) => ({
      ...toJobView(offer.booking),
      status: "AWAITING_WORKER" as BookingStatus,
      addressText: null,
      customerNote: null,
      customerPhone: null,
      offerExpiresAt: offer.expiresAt.toISOString(),
      offerId: offer.id,
      nextAction: "accept" as const,
    })),
    today,
    upcoming,
    history: historyJobs.map((job) => toJobView(job)),
  };
}

function toJobView(job: {
  id: string;
  bookingNo: string;
  status: BookingStatus;
  slotStart: Date;
  slotEnd: Date;
  ward: number;
  addressText: string;
  customerNote: string;
  estimatePaisa: number;
  discountPaisa: number;
  commissionBps: number;
  completedAt: Date | null;
  review: { id: string } | null;
  service: { name: string; slug: string };
  customer: { phone: string };
  company: { name: string; billingMode: "CASH" | "MONTHLY" } | null;
  parts: {
    id: string;
    name: string;
    amountPaisa: number;
    status: "REQUESTED" | "APPROVED" | "DECLINED";
    createdAt: Date;
  }[];
}, options?: { canAct?: boolean }): WorkerJobView {
  // Loyalty discounts are platform-funded; commission follows the net price,
  // matching the ledger gross written at completion.
  const netPaisa = Math.max(0, job.estimatePaisa - job.discountPaisa);
  const commissionPaisa = commissionOf(netPaisa, job.commissionBps);
  // Address and customer note stay visible through completion, then are
  // retained no longer: cancelled / no-show jobs show neither.
  const detailsRevealed =
    job.status === "CONFIRMED" ||
    job.status === "EN_ROUTE" ||
    job.status === "IN_PROGRESS" ||
    job.status === "AWAITING_CONFIRMATION" ||
    job.status === "COMPLETED";

  return {
    id: job.id,
    bookingNo: job.bookingNo,
    status: job.status,
    slotStart: job.slotStart.toISOString(),
    slotEnd: job.slotEnd.toISOString(),
    serviceName: job.service.name,
    serviceSlug: job.service.slug,
    ward: job.ward,
    addressText: detailsRevealed ? job.addressText : null,
    // The phone is revealed only once the pro is on the way.
    customerPhone:
      job.status === "EN_ROUTE" || job.status === "IN_PROGRESS" || job.status === "AWAITING_CONFIRMATION"
        ? job.customer.phone
        : null,
    customerNote: detailsRevealed ? job.customerNote : null,
    company: job.company,
    estimatePaisa: job.estimatePaisa,
    commissionPaisa,
    payoutPaisa: netPaisa - commissionPaisa,
    offerExpiresAt: null,
    offerId: null,
    nextAction: options?.canAct === false ? null : nextActionFor(job.status),
    canRequestReview: canReviewBooking({
      status: job.status,
      completedAt: job.completedAt,
      hasReview: Boolean(job.review),
    }),
    parts: job.parts.map((part) => ({
      id: part.id,
      name: part.name,
      amountPaisa: part.amountPaisa,
      status: part.status,
      createdAt: part.createdAt.toISOString(),
    })),
  };
}

export async function getWorkerJob(userId: string, bookingId: string): Promise<WorkerJobView | null> {
  const prisma = getPrisma();
  const profile = await getWorkerProfile(userId);
  if (!profile) return null;

  const job = await prisma.booking.findFirst({
    where: { id: bookingId, workerId: profile.id },
    select: eventSelect,
  });

  const canWork = canDoActiveWork(profile);
  if (job) return toJobView(job, { canAct: canWork });

  if (!canWork) return null;

  // A job the pro has been offered but not accepted yet.
  const offer = await prisma.bookingOffer.findFirst({
    where: {
      bookingId,
      workerId: profile.id,
      status: "OFFERED",
      expiresAt: { gt: new Date() },
      booking: { status: "AWAITING_WORKER" },
    },
    select: { id: true, expiresAt: true, booking: { select: eventSelect } },
  });
  if (!offer) return null;

  return {
    ...toJobView(offer.booking),
    status: "AWAITING_WORKER",
    addressText: null,
    customerNote: null,
    customerPhone: null,
    offerExpiresAt: offer.expiresAt.toISOString(),
    offerId: offer.id,
    nextAction: "accept",
  };
}

/** Runs the offer loop forward when a pro views their queue. */
export async function sweepWorkerOffers(bookingIds: string[]): Promise<void> {
  for (const bookingId of bookingIds) {
    try {
      await offerNext(bookingId);
    } catch {
      // A sweep must never break the queue screen.
    }
  }
}
