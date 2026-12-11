import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";

export type FavoritePro = {
  workerId: string;
  name: string;
  ratingAvg: number | null;
  ratingCount: number;
  completedJobs: number;
  available: boolean;
  services: { slug: string; name: string }[];
};

/** Toggle: saves an unsaved pro, removes a saved one. Returns the new state. */
export async function toggleFavorite(input: {
  customerId: string;
  workerId: string;
}): Promise<{ saved: boolean }> {
  const prisma = getPrisma();

  // Removal must work even when the pro was suspended or left.
  const existing = await prisma.favorite.findUnique({
    where: { customerId_workerId: { customerId: input.customerId, workerId: input.workerId } },
    select: { id: true },
  });
  if (existing) {
    await prisma.favorite.delete({ where: { id: existing.id } });
    return { saved: false };
  }

  const worker = await prisma.workerProfile.findUnique({
    where: { id: input.workerId },
    select: { id: true, isActive: true, verificationState: true },
  });
  if (!worker || !worker.isActive || worker.verificationState !== "VERIFIED") {
    throw new AppError("NOT_FOUND", "That pro does not exist.", 404);
  }

  await prisma.favorite.create({
    data: { customerId: input.customerId, workerId: input.workerId },
  });
  return { saved: true };
}

/** A pro from a rebook link, only if they are active and offer the service. */
export async function getPreferredProForService(
  workerId: string,
  serviceSlug: string,
): Promise<{ workerId: string; name: string; ratingAvg: number | null } | null> {
  const row = await getPrisma().workerProfile.findFirst({
    where: {
      id: workerId,
      isActive: true,
      verificationState: "VERIFIED",
      services: { some: { service: { slug: serviceSlug } } },
    },
    select: { id: true, displayName: true, ratingAvg: true },
  });
  return row ? { workerId: row.id, name: row.displayName, ratingAvg: row.ratingAvg } : null;
}

export async function isFavorite(customerId: string, workerId: string): Promise<boolean> {
  const row = await getPrisma().favorite.findUnique({
    where: { customerId_workerId: { customerId, workerId } },
    select: { id: true },
  });
  return row !== null;
}

export async function listFavorites(customerId: string): Promise<FavoritePro[]> {
  const rows = await getPrisma().favorite.findMany({
    where: { customerId },
    orderBy: { createdAt: "desc" },
    select: {
      worker: {
        select: {
          id: true,
          displayName: true,
          ratingAvg: true,
          ratingCount: true,
          completedJobs: true,
          isActive: true,
          verificationState: true,
          services: {
            orderBy: { service: { name: "asc" } },
            select: { service: { select: { slug: true, name: true } } },
          },
        },
      },
    },
  });
  return rows.map((row) => ({
    workerId: row.worker.id,
    name: row.worker.displayName,
    ratingAvg: row.worker.ratingAvg,
    ratingCount: row.worker.ratingCount,
    completedJobs: row.worker.completedJobs,
    available: row.worker.isActive && row.worker.verificationState === "VERIFIED",
    services: row.worker.services.map((entry) => entry.service),
  }));
}
