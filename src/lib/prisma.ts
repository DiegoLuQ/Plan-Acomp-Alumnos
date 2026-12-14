import { PrismaClient } from '@prisma/client';

/**
 * Cliente Prisma base — SIN filtro de tenant.
 *
 * ⚠️ USO RESTRINGIDO. Solo puede importarse desde:
 *   - src/lib/session.ts       (resolver la sesión antes de conocer el colegio)
 *   - src/lib/auth.ts          (login: buscar usuario por email en todos los colegios)
 *   - prisma/*.ts              (seed y scripts)
 *   - src/lib/audit.ts         (LogAuditoria no lleva relación de tenant)
 *
 * Para todo lo demás usar `getTenantDb()` de src/lib/session.ts, que devuelve
 * un cliente con el colegioId inyectado automáticamente.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
