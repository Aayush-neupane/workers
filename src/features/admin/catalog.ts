import "server-only";
import { Prisma } from "@prisma/client";
import type {
  CategoryCreateInput,
  CategoryUpdateInput,
  ServiceCreateInput,
  ServiceUpdateInput,
} from "@/contracts/admin";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";

export type AdminCategory = {
  id: string;
  slug: string;
  name: string;
  nameNe: string | null;
  summary: string;
  commissionBps: number | null;
  sortOrder: number;
  isActive: boolean;
  services: number;
};

export type AdminService = {
  id: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  name: string;
  nameNe: string | null;
  summary: string;
  description: string;
  pricingModel: string;
  basePricePaisa: number;
  durationMinutes: number;
  inclusions: string[];
  exclusions: string[];
  requiredItems: string[];
  sortOrder: number;
  isActive: boolean;
};

export async function listAdminCatalog(limit = 500): Promise<{
  categories: AdminCategory[];
  services: AdminService[];
}> {
  const prisma = getPrisma();
  const take = Math.min(Math.max(Math.trunc(limit) || 1, 1), 500);
  const [categories, services] = await Promise.all([
    prisma.category.findMany({
      take,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { services: true } } },
    }),
    prisma.service.findMany({
      take,
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }, { name: "asc" }],
      include: { category: { select: { name: true } } },
    }),
  ]);

  return {
    categories: categories.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      nameNe: row.nameNe,
      summary: row.summary,
      commissionBps: row.commissionBps,
      sortOrder: row.sortOrder,
      isActive: row.isActive,
      services: row._count.services,
    })),
    services: services.map((row) => ({
      id: row.id,
      slug: row.slug,
      categoryId: row.categoryId,
      categoryName: row.category.name,
      name: row.name,
      nameNe: row.nameNe,
      summary: row.summary,
      description: row.description,
      pricingModel: row.pricingModel,
      basePricePaisa: row.basePricePaisa,
      durationMinutes: row.durationMinutes,
      inclusions: row.inclusions,
      exclusions: row.exclusions,
      requiredItems: row.requiredItems,
      sortOrder: row.sortOrder,
      isActive: row.isActive,
    })),
  };
}

export async function getAdminService(serviceId: string): Promise<AdminService | null> {
  const catalog = await listAdminCatalog();
  return catalog.services.find((service) => service.id === serviceId) ?? null;
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export async function createCategory(
  input: CategoryCreateInput,
  actorUserId: string,
): Promise<string> {
  try {
    return await getPrisma().$transaction(async (tx) => {
      const category = await tx.category.create({
        data: {
          slug: input.slug,
          name: input.name,
          nameNe: input.nameNe ?? null,
          summary: input.summary,
          commissionBps: input.commissionBps ?? null,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
        },
        select: { id: true },
      });
      await writeAudit(tx, {
        actorUserId,
        action: "CATEGORY_CREATE",
        entityType: "category",
        entityId: category.id,
        metadata: { name: input.name },
      });
      return category.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("VALIDATION", "That category slug is already in use.", 422, {
        slug: ["Already in use."],
      });
    }
    throw error;
  }
}

export async function updateCategory(
  categoryId: string,
  input: CategoryUpdateInput,
  actorUserId: string,
): Promise<void> {
  await getPrisma().$transaction(async (tx) => {
    const existing = await tx.category.findUnique({
      where: { id: categoryId },
      select: { id: true, commissionBps: true, isActive: true },
    });
    if (!existing) throw new AppError("NOT_FOUND", "That category does not exist.", 404);

    if (input.isActive === false && existing.isActive) {
      const activeServices = await tx.service.count({
        where: { categoryId, isActive: true },
      });
      if (activeServices > 0) {
        throw new AppError(
          "CONFLICT",
          `This category still has ${activeServices} active service(s). Deactivate those first.`,
          409,
        );
      }
    }

    await tx.category.update({
      where: { id: categoryId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.nameNe !== undefined ? { nameNe: input.nameNe } : {}),
        ...(input.summary !== undefined ? { summary: input.summary } : {}),
        ...(input.commissionBps !== undefined ? { commissionBps: input.commissionBps } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    await writeAudit(tx, {
      actorUserId,
      action: "CATEGORY_UPDATE",
      entityType: "category",
      entityId: categoryId,
      metadata: {
        fields: Object.keys(input),
        from: { commissionBps: existing.commissionBps, isActive: existing.isActive },
        to: {
          commissionBps: input.commissionBps ?? existing.commissionBps,
          isActive: input.isActive ?? existing.isActive,
        },
      },
    });
  });
}

export async function createService(
  input: ServiceCreateInput,
  actorUserId: string,
): Promise<string> {
  try {
    return await getPrisma().$transaction(async (tx) => {
      const category = await tx.category.findUnique({
        where: { id: input.categoryId },
        select: { id: true, isActive: true },
      });
      if (!category) throw new AppError("VALIDATION", "That category does not exist.", 422);
      if (!category.isActive && (input.isActive ?? true)) {
        throw new AppError(
          "VALIDATION",
          "That category is inactive. Reactivate it or save this service as inactive.",
          422,
          { categoryId: ["Category is inactive."] },
        );
      }

      const service = await tx.service.create({
        data: {
          slug: input.slug,
          categoryId: input.categoryId,
          name: input.name,
          nameNe: input.nameNe ?? null,
          summary: input.summary,
          description: input.description,
          pricingModel: input.pricingModel,
          basePricePaisa: input.basePricePaisa,
          durationMinutes: input.durationMinutes,
          inclusions: input.inclusions ?? [],
          exclusions: input.exclusions ?? [],
          requiredItems: input.requiredItems ?? [],
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
        },
        select: { id: true },
      });
      await writeAudit(tx, {
        actorUserId,
        action: "SERVICE_CREATE",
        entityType: "service",
        entityId: service.id,
        metadata: { name: input.name, basePricePaisa: input.basePricePaisa },
      });
      return service.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("VALIDATION", "That service slug is already in use.", 422, {
        slug: ["Already in use."],
      });
    }
    throw error;
  }
}

export async function updateService(
  serviceId: string,
  input: ServiceUpdateInput,
  actorUserId: string,
): Promise<void> {
  await getPrisma().$transaction(async (tx) => {
    const existing = await tx.service.findUnique({
      where: { id: serviceId },
      select: { id: true, pricingModel: true, basePricePaisa: true, isActive: true, categoryId: true },
    });
    if (!existing) throw new AppError("NOT_FOUND", "That service does not exist.", 404);

    const nextPricingModel = input.pricingModel ?? existing.pricingModel;
    const nextBasePricePaisa = input.basePricePaisa ?? existing.basePricePaisa;
    if (
      nextBasePricePaisa <= 0 &&
      nextPricingModel !== "INSPECTION_QUOTE" &&
      nextPricingModel !== "CUSTOM_QUOTE"
    ) {
      throw new AppError(
        "VALIDATION",
        "Set a price above zero unless this service is quoted after inspection.",
        422,
        { basePricePaisa: ["Enter a price above zero."] },
      );
    }

    if (input.categoryId) {
      const category = await tx.category.findUnique({
        where: { id: input.categoryId },
        select: { id: true, isActive: true },
      });
      if (!category) throw new AppError("VALIDATION", "That category does not exist.", 422);
      if (!category.isActive && (input.isActive ?? existing.isActive)) {
        throw new AppError(
          "VALIDATION",
          "That category is inactive. Reactivate it or save this service as inactive.",
          422,
          { categoryId: ["Category is inactive."] },
        );
      }
    }

    await tx.service.update({
      where: { id: serviceId },
      data: {
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.nameNe !== undefined ? { nameNe: input.nameNe } : {}),
        ...(input.summary !== undefined ? { summary: input.summary } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.pricingModel !== undefined ? { pricingModel: input.pricingModel } : {}),
        ...(input.basePricePaisa !== undefined ? { basePricePaisa: input.basePricePaisa } : {}),
        ...(input.durationMinutes !== undefined ? { durationMinutes: input.durationMinutes } : {}),
        ...(input.inclusions !== undefined ? { inclusions: input.inclusions } : {}),
        ...(input.exclusions !== undefined ? { exclusions: input.exclusions } : {}),
        ...(input.requiredItems !== undefined ? { requiredItems: input.requiredItems } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    await writeAudit(tx, {
      actorUserId,
      action: "SERVICE_UPDATE",
      entityType: "service",
      entityId: serviceId,
      metadata: {
        fields: Object.keys(input),
        from: {
          basePricePaisa: existing.basePricePaisa,
          pricingModel: existing.pricingModel,
          isActive: existing.isActive,
        },
        to: {
          basePricePaisa: nextBasePricePaisa,
          pricingModel: nextPricingModel,
          isActive: input.isActive ?? existing.isActive,
        },
      },
    });
  });
}
