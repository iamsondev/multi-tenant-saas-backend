import bcrypt from 'bcryptjs';
import { Prisma, Role } from '@prisma/client';
import { prisma } from '../../../config/prisma';
import { AppError } from '../../../utils/AppError';
import { getEnabledFeatureKeys, invalidatePlan } from '../../../utils/featureCache';
import {
  CreateTenantInput,
  ListTenantsQuery,
  UpdateTenantInput,
} from './tenants.schema';

const BCRYPT_COST = 10;

export async function listTenants(query: ListTenantsQuery) {
  const { page, limit, search, isActive } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.TenantWhereInput = {};
  if (isActive !== undefined) {
    where.isActive = isActive;
  }
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { slug: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [tenants, total] = await Promise.all([
    prisma.tenant.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
        createdAt: true,
        plan: { select: { id: true, name: true } },
        _count: { select: { users: true } },
      },
    }),
    prisma.tenant.count({ where }),
  ]);

  return {
    items: tenants.map((t) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      isActive: t.isActive,
      createdAt: t.createdAt,
      plan: t.plan,
      userCount: t._count.users,
    })),
    meta: { page, limit, total },
  };
}

export async function getTenantById(id: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      slug: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      plan: { select: { id: true, name: true } },
      _count: { select: { users: true } },
    },
  });

  if (!tenant) {
    throw AppError.notFound('Tenant not found');
  }

  const enabledFeatures = await getEnabledFeatureKeys(tenant.plan.id);

  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    isActive: tenant.isActive,
    createdAt: tenant.createdAt,
    updatedAt: tenant.updatedAt,
    plan: {
      ...tenant.plan,
      enabledFeatures: Array.from(enabledFeatures),
    },
    userCount: tenant._count.users,
  };
}

export async function createTenant(input: CreateTenantInput) {
  const [plan, existingSlug] = await Promise.all([
    prisma.plan.findUnique({
      where: { id: input.planId },
      select: { id: true, name: true },
    }),
    prisma.tenant.findUnique({
      where: { slug: input.slug },
      select: { id: true },
    }),
  ]);

  if (!plan) {
    throw AppError.badRequest('Selected plan does not exist', 'INVALID_PLAN');
  }

  if (existingSlug) {
    throw AppError.conflict(`Tenant slug "${input.slug}" is already taken`);
  }

  const passwordHash = input.admin
    ? await bcrypt.hash(input.admin.password, BCRYPT_COST)
    : null;

  const result = await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: {
        name: input.name,
        slug: input.slug,
        planId: input.planId,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
        createdAt: true,
        plan: { select: { id: true, name: true } },
      },
    });

    let adminUser: { id: string; name: string; email: string; role: Role } | null = null;

    if (input.admin && passwordHash) {
      adminUser = await tx.user.create({
        data: {
          tenantId: tenant.id,
          name: input.admin.name,
          email: input.admin.email,
          passwordHash,
          role: Role.TENANT_ADMIN,
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      });
    }

    return { tenant, admin: adminUser };
  });

  return result;
}

export async function updateTenant(id: string, input: UpdateTenantInput) {
  const existing = await prisma.tenant.findUnique({
    where: { id },
    select: { id: true, planId: true },
  });

  if (!existing) {
    throw AppError.notFound('Tenant not found');
  }

  if (input.planId !== undefined) {
    const plan = await prisma.plan.findUnique({
      where: { id: input.planId },
      select: { id: true },
    });
    if (!plan) {
      throw AppError.badRequest('Selected plan does not exist', 'INVALID_PLAN');
    }
  }

  const updated = await prisma.tenant.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.planId !== undefined ? { planId: input.planId } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    select: {
      id: true,
      name: true,
      slug: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      plan: { select: { id: true, name: true } },
    },
  });

  if (input.planId !== undefined && input.planId !== existing.planId) {
    // Safety measure: resolveTenant reads the tenant's planId from DB on each request,
    // so correctness does not depend on this invalidation, but we clear both plans anyway.
    invalidatePlan(existing.planId);
    invalidatePlan(input.planId);
  }

  return updated;
}

// Note: No DELETE endpoint for tenants. Deleting a tenant would cascade-delete
// all its users, projects, and tasks, so soft deactivation (isActive = false) is the safe default.
