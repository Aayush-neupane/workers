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

  const offers = await prisma.bookingOffer.findMany({
    where: {
      workerId: profile.id,
      status: "OFFERED",
      expiresAt: { gt: new Date() },
      booking: { status: "AWAITING_WORKER" },
    },
    orderBy: { expiresAt: "asc" },
    select: { id: true, expiresAt: true, booking: { select: eventSelect } },
  });

  const jobs = await prisma.booking.findMany({
    where: {
      workerId: profile.id,
      status: { in: [...ACTIVE_JOB_STATUSES, "COMPLETED", "CANCELLED", "NO_SHOW"] },
    },
    orderBy: { slotStart: "desc" },
    take: 60,
    select: eventSelect,
  });

  const todayKey = nepalDateKey(new Date());
  const today: WorkerJobView[] = [];
  const upcoming: WorkerJobView[] = [];
  const history: WorkerJobView[] = [];

  for (const job of jobs) {
    const view = toJobView(job);
    if (ACTIVE_JOB_STATUSES.includes(job.status)) {
      if (nepalDateKey(job.slotStart) === todayKey) today.push(view);
      else upcoming.push(view);
    } else {
      history.push(view);
    }
  }

  today.sort((left, right) => left.slotStart.localeCompare(right.slotStart));
  upcoming.sort((left, right) => left.slotStart.localeCompare(right.slotStart));

  return {
    profile,
    offers: offers.map((offer) => ({
      ...toJobView(offer.booking),
      status: "AWAITING_WORKER" as BookingStatus,
      addressText: null,
      customerPhone: null,
      offerExpiresAt: offer.expiresAt.toISOString(),
      offerId: offer.id,
      nextAction: "accept" as const,
    })),
    today,
    upcoming,
    history,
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
}): WorkerJobView {
  // Loyalty discounts are platform-funded; commission follows the net price.
  const commissionPaisa = commissionOf(
    Math.max(0, job.estimatePaisa - job.discountPaisa),
    job.commissionBps,
  );
  const accepted = job.status !== "AWAITING_WORKER";

  return {
    id: job.id,
    bookingNo: job.bookingNo,
    status: job.status,
    slotStart: job.slotStart.toISOString(),
    slotEnd: job.slotEnd.toISOString(),
    serviceName: job.service.name,
    serviceSlug: job.service.slug,
    ward: job.ward,
    addressText: accepted ? job.addressText : null,
    // The phone is revealed only once the pro is on the way.
    customerPhone:
      job.status === "EN_ROUTE" || job.status === "IN_PROGRESS" || job.status === "AWAITING_CONFIRMATION"
        ? job.customer.phone
        : null,
    customerNote: accepted ? job.customerNote : null,
    company: job.company,
    estimatePaisa: job.estimatePaisa,
    commissionPaisa,
    payoutPaisa: job.estimatePaisa - commissionPaisa,
    offerExpiresAt: null,
    offerId: null,
    nextAction: nextActionFor(job.status),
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

  if (job) return toJobView(job);

  // A job the pro has been offered but not accepted yet.
  const offer = await prisma.bookingOffer.findFirst({
    where: { bookingId, workerId: profile.id, status: "OFFERED" },
    select: { id: true, expiresAt: true, booking: { select: eventSelect } },
  });
  if (!offer) return null;

  return {
    ...toJobView(offer.booking),
    status: "AWAITING_WORKER",
    addressText: null,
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
