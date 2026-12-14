import "server-only";
import type { Role } from "@prisma/client";
import { getPrisma } from "@/lib/db";
import { getAdminSettings } from "@/features/admin/settings";
import { searchServices } from "@/features/catalog/catalog";
import { getRewardBalance } from "@/features/rewards/rewards";
import {
  POINTS_PER_NPR100,
  REDEEM_DISCOUNT_PAISA,
  REDEEM_POINTS,
} from "@/features/rewards/rules";
import { answerRules, fallbackAnswer, type AssistantAnswer, type AssistantPersona } from "./rules";

function personaFor(roles: Role[]): AssistantPersona {
  if (roles.some((role) => ["ADMIN", "SUPERADMIN", "SUPPORT"].includes(role))) return "admin";
  if (roles.includes("WORKER")) return "worker";
  return "customer";
}

export async function askAssistant(input: {
  userId: string | null;
  roles: Role[];
  message: string;
}): Promise<AssistantAnswer> {
  const prisma = getPrisma();
  const persona = personaFor(input.roles);
  const settings = await getAdminSettings();
  const services = (await searchServices({ limit: 20 })).map((service) => ({
    name: service.name,
    slug: service.slug,
    category: service.category.name,
  }));

  let bookings: { id: string; bookingNo: string; serviceName: string; status: string }[] = [];
  let jobs: typeof bookings = [];
  let points: number | null = null;

  if (input.userId) {
    const [customerRows, profile] = await Promise.all([
      prisma.booking.findMany({
        where: { customerId: input.userId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { id: true, bookingNo: true, status: true, service: { select: { name: true } } },
      }),
      prisma.workerProfile.findUnique({
        where: { userId: input.userId },
        select: { id: true },
      }),
    ]);

    // A booking-number question fetches that booking specifically, not just
    // the recent-five list the rules engine searches.
    const bookingRef = input.message.match(/SD-?\d{4}-?\d{3,6}/i)?.[0];
    if (bookingRef) {
      const parts = bookingRef.toUpperCase().replace(/\D/g, "");
      const wanted = `SD-${parts.slice(0, 4)}-${parts.slice(4).padStart(4, "0")}`;
      const known = customerRows.some((r) => r.bookingNo === wanted);
      if (!known) {
        const specific = await prisma.booking.findFirst({
          where: {
            bookingNo: wanted,
            OR: [
              { customerId: input.userId },
              ...(profile ? [{ workerId: profile.id }] : []),
            ],
          },
          select: { id: true, bookingNo: true, status: true, service: { select: { name: true } } },
        });
        if (specific) {
          (customerRows as typeof customerRows).unshift(specific);
        }
      }
    }

    bookings = customerRows.map((row) => ({
      id: row.id,
      bookingNo: row.bookingNo,
      serviceName: row.service.name,
      status: row.status,
    }));

    if (profile) {
      const jobRows = await prisma.booking.findMany({
        where: {
          workerId: profile.id,
          status: {
            in: [
              "AWAITING_WORKER",
              "CONFIRMED",
              "EN_ROUTE",
              "IN_PROGRESS",
              "AWAITING_CONFIRMATION",
              "DISPUTED",
            ],
          },
        },
        orderBy: { slotStart: "desc" },
        take: 5,
        select: { id: true, bookingNo: true, status: true, service: { select: { name: true } } },
      });
      jobs = jobRows.map((row) => ({
        id: row.id,
        bookingNo: row.bookingNo,
        serviceName: row.service.name,
        status: row.status,
      }));
    }

    if (settings.featureFlags.rewards) {
      points = await getRewardBalance(input.userId);
    }
  }

  return (
    answerRules(input.message, {
      signedIn: Boolean(input.userId),
      persona,
      services,
      bookings,
      jobs,
      points,
      commissionPct: settings.commissionBps / 100,
      pointsPerNpr100: POINTS_PER_NPR100,
      redeemPoints: REDEEM_POINTS,
      redeemDiscountRupees: REDEEM_DISCOUNT_PAISA / 100,
    }) ?? fallbackAnswer()
  );
}
