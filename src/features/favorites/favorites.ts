import "server-only";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { isSelfFavorite } from "@/contracts/favorites";

export { isSelfFavorite };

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

  return prisma.$transaction(async (tx) => {
    // Removal must work even when the pro was suspended or left.
    const removed = await tx.favorite.deleteMany({
      where: { customerId: input.customerId, workerId: input.workerId },
    });
    if (removed.count === 1) return { saved: false };

    const worker = await tx.workerProfile.findUnique({
      where: { id: input.workerId },
      select: { id: true, isActive: true, verificationState: true, userId: true },
    });
    if (!worker || !worker.isActive || worker.verificationState !== "VERIFIED") {
      throw new AppError("NOT_FOUND", "That pro does not exist.", 404);
    }
    if (isSelfFavorite(input.customerId, worker.userId)) {
      throw new AppError("VALIDATION", "You cannot favorite yourself.", 422);
    }

    try {
      await tx.favorite.create({
        data: { customerId: input.customerId, workerId: input.workerId },
      });
    } catch (error) {
      // Racing toggle created the row first: resulting state is saved.
      if ((error as { code?: string }).code === "P2002") return { saved: true };
      throw error;
    }
    return { saved: true };
  });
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
