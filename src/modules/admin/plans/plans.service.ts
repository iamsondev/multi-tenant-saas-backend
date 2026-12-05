import { prisma } from '../../../config/prisma';
import { AppError } from '../../../utils/AppError';
import { invalidatePlan } from '../../../utils/featureCache';
import {
  CreatePlanInput,
  UpdatePlanFeaturesInput,
  UpdatePlanInput,
} from './plans.schema';

interface PlanFeatureView {
  key: string;
  name: string;
  enabled: boolean;
}

interface PlanView {
  id: string;
  name: string;
  priceCents: number;
  tenantCount: number;
  features: PlanFeatureView[];
}

function formatPlan(
  plan: {
    id: string;
    name: string;
    priceCents: number;
    _count: { tenants: number };
    features: Array<{ enabled: boolean; feature: { key: string; name: string } }>;
  },
  allFeatures: Array<{ key: string; name: string }>
): PlanView {
  const enabledMap = new Map<string, boolean>();
  for (const pf of plan.features) {
    enabledMap.set(pf.feature.key, pf.enabled);
  }

  return {
    id: plan.id,
    name: plan.name,
    priceCents: plan.priceCents,
    tenantCount: plan._count.tenants,
    features: allFeatures.map((f) => ({
      key: f.key,
      name: f.name,
      enabled: enabledMap.get(f.key) ?? false,
    })),
  };
}

export async function listPlans(): Promise<PlanView[]> {
  const [plans, allFeatures] = await Promise.all([
    prisma.plan.findMany({
      orderBy: { priceCents: 'asc' },
      include: {
        _count: { select: { tenants: true } },
        features: {
          include: {
            feature: { select: { key: true, name: true } },
          },
        },
      },
    }),
    prisma.feature.findMany({
      orderBy: { key: 'asc' },
      select: { key: true, name: true },
    }),
  ]);

  return plans.map((plan) => formatPlan(plan, allFeatures));
}

export async function getPlanById(id: string): Promise<PlanView> {
  const [plan, allFeatures] = await Promise.all([
    prisma.plan.findUnique({
      where: { id },
      include: {
        _count: { select: { tenants: true } },
        features: {
          include: {
            feature: { select: { key: true, name: true } },
          },
        },
      },
    }),
    prisma.feature.findMany({
      orderBy: { key: 'asc' },
      select: { key: true, name: true },
    }),
  ]);

  if (!plan) {
    throw AppError.notFound('Plan not found');
  }

  return formatPlan(plan, allFeatures);
}

export async function createPlan(input: CreatePlanInput): Promise<PlanView> {
  const existing = await prisma.plan.findUnique({
    where: { name: input.name },
    select: { id: true },
  });
  if (existing) {
    throw AppError.conflict(`Plan "${input.name}" already exists`);
  }

  const allFeatures = await prisma.feature.findMany({
    orderBy: { key: 'asc' },
    select: { id: true, key: true, name: true },
  });

  const featureByKey = new Map(allFeatures.map((f) => [f.key, f]));
  const requestedMap = new Map<string, boolean>();

  if (input.features) {
    const unknownKeys: string[] = [];
    for (const item of input.features) {
      if (!featureByKey.has(item.featureKey)) {
        unknownKeys.push(item.featureKey);
      } else {
        requestedMap.set(item.featureKey, item.enabled);
      }
    }
    if (unknownKeys.length > 0) {
      throw AppError.badRequest('Unknown feature keys provided', 'VALIDATION_ERROR', {
        unknownKeys,
      });
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    const plan = await tx.plan.create({
      data: {
        name: input.name,
        priceCents: input.priceCents,
      },
    });

    if (allFeatures.length > 0) {
      await tx.planFeature.createMany({
        data: allFeatures.map((f) => ({
          planId: plan.id,
          featureId: f.id,
          enabled: requestedMap.get(f.key) ?? false,
        })),
      });
    }

    return plan;
  });

  return getPlanById(created.id);
}

export async function updatePlan(id: string, input: UpdatePlanInput): Promise<PlanView> {
  const existing = await prisma.plan.findUnique({
    where: { id },
    select: { id: true, name: true },
  });
  if (!existing) {
    throw AppError.notFound('Plan not found');
  }

  if (input.name && input.name !== existing.name) {
    const duplicate = await prisma.plan.findUnique({
      where: { name: input.name },
      select: { id: true },
    });
    if (duplicate) {
      throw AppError.conflict(`Plan "${input.name}" already exists`);
    }
  }

  await prisma.plan.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.priceCents !== undefined ? { priceCents: input.priceCents } : {}),
    },
  });

  return getPlanById(id);
}

export async function deletePlan(id: string): Promise<void> {
  const plan = await prisma.plan.findUnique({
    where: { id },
    include: { _count: { select: { tenants: true } } },
  });
  if (!plan) {
    throw AppError.notFound('Plan not found');
  }

  if (plan._count.tenants > 0) {
    throw AppError.conflict(
      `Cannot delete plan: ${plan._count.tenants} tenant(s) are currently using it`,
      'PLAN_IN_USE'
    );
  }

  await prisma.plan.delete({ where: { id } });
  invalidatePlan(id);
}

export async function updatePlanFeatures(
  id: string,
  items: UpdatePlanFeaturesInput
): Promise<PlanView> {
  const plan = await prisma.plan.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!plan) {
    throw AppError.notFound('Plan not found');
  }

  // Reject duplicate featureKeys in the payload.
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const item of items) {
    if (seen.has(item.featureKey)) {
      duplicates.push(item.featureKey);
    }
    seen.add(item.featureKey);
  }
  if (duplicates.length > 0) {
    throw AppError.badRequest('Duplicate featureKeys in request body', 'VALIDATION_ERROR', {
      duplicates,
    });
  }

  const allFeatures = await prisma.feature.findMany({
    select: { id: true, key: true },
  });
  const featureByKey = new Map(allFeatures.map((f) => [f.key, f]));

  const unknownKeys = items
    .filter((item) => !featureByKey.has(item.featureKey))
    .map((item) => item.featureKey);

  if (unknownKeys.length > 0) {
    throw AppError.badRequest('Unknown feature keys provided', 'VALIDATION_ERROR', {
      unknownKeys,
    });
  }

  await prisma.$transaction(async (tx) => {
    for (const item of items) {
      const feature = featureByKey.get(item.featureKey)!;
      await tx.planFeature.upsert({
        where: {
          planId_featureId: {
            planId: id,
            featureId: feature.id,
          },
        },
        update: { enabled: item.enabled },
        create: {
          planId: id,
          featureId: feature.id,
          enabled: item.enabled,
        },
      });
    }
  });

  // Invalidate cache AFTER transaction commit so concurrent readers never cache stale pre-commit data.
  invalidatePlan(id);

  return getPlanById(id);
}
