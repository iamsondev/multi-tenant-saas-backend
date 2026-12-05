import { PrismaClient } from '@prisma/client';
import { env } from './env';

// Reuse the PrismaClient instance across hot reloads in development
// so tsx watch does not exhaust database connections.
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
