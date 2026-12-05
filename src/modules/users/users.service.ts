import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/AppError';
import { CreateUserInput, ListUsersQuery, UpdateUserInput } from './users.schema';

const BCRYPT_COST = 10;

// Users are NOT covered by getTenantDb (Super Admin has tenantId = null),
// so every query in this service MUST filter by tenantId explicitly.

const userPublicSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export async function listUsers(tenantId: string, query: ListUsersQuery) {
  const { page, limit, search, role, isActive } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.UserWhereInput = { tenantId };
  if (role !== undefined) {
    where.role = role;
  }
  if (isActive !== undefined) {
    where.isActive = isActive;
  }
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: userPublicSelect,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    items,
    meta: { page, limit, total },
  };
}

export async function createUser(tenantId: string, input: CreateUserInput) {
  const existing = await prisma.user.findUnique({
    where: {
      tenantId_email: { tenantId, email: input.email },
    },
    select: { id: true },
  });

  if (existing) {
    throw AppError.conflict(`User with email "${input.email}" already exists in this tenant`);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);

  return prisma.user.create({
    data: {
      tenantId,
      name: input.name,
      email: input.email,
      passwordHash,
      role: input.role,
      isActive: true,
    },
    select: userPublicSelect,
  });
}

export async function updateUser(
  tenantId: string,
  targetUserId: string,
  actorUserId: string,
  input: UpdateUserInput
) {
  const existing = await prisma.user.findFirst({
    where: { id: targetUserId, tenantId },
    select: { id: true },
  });

  if (!existing) {
    throw AppError.notFound('User not found');
  }

  // Prevent an admin from demoting or deactivating themselves and locking out the tenant.
  if (targetUserId === actorUserId && (input.role !== undefined || input.isActive !== undefined)) {
    throw AppError.conflict('You cannot change your own role or active status');
  }

  const passwordHash =
    input.password !== undefined ? await bcrypt.hash(input.password, BCRYPT_COST) : undefined;

  return prisma.user.update({
    where: { id: targetUserId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(passwordHash !== undefined ? { passwordHash } : {}),
    },
    select: userPublicSelect,
  });
}

export async function deleteUser(
  tenantId: string,
  targetUserId: string,
  actorUserId: string
): Promise<void> {
  if (targetUserId === actorUserId) {
    throw AppError.conflict('You cannot delete your own account');
  }

  const existing = await prisma.user.findFirst({
    where: { id: targetUserId, tenantId },
    select: { id: true },
  });

  if (!existing) {
    throw AppError.notFound('User not found');
  }

  try {
    await prisma.user.delete({
      where: { id: targetUserId },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
      throw AppError.conflict(
        'User owns existing projects and cannot be deleted; deactivate the user instead'
      );
    }
    throw err;
  }
}
