import { prisma } from '../../../config/prisma';

export async function listFeatures() {
  return prisma.feature.findMany({
    orderBy: { key: 'asc' },
    select: {
      id: true,
      key: true,
      name: true,
    },
  });
}
