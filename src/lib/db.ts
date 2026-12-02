import { PrismaClient } from "@prisma/client";

/**
 * One Prisma client per process. Imported only by features, route handlers
 * and server components — never by client components.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = new PrismaClient();
  }
  return globalForPrisma.prisma;
}
