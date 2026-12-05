import dotenv from 'dotenv';
import { PrismaClient, Role, TaskStatus, Plan, Feature, Tenant, User } from '@prisma/client';
import bcrypt from 'bcryptjs';

dotenv.config();

// TODO: Replace local PrismaClient with shared instance from src/config/prisma.ts once created.
const prisma = new PrismaClient();

const BCRYPT_COST = 10;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

async function seedFeatures(): Promise<Record<string, Feature>> {
  const featureDefs = [
    { key: 'projects', name: 'Projects' },
    { key: 'tasks', name: 'Tasks' },
    { key: 'analytics', name: 'Analytics' },
    { key: 'export', name: 'CSV Export' },
  ];

  const featuresByKey: Record<string, Feature> = {};

  for (const def of featureDefs) {
    // Upsert by unique key so re-running the seed never creates duplicate features.
    const feature = await prisma.feature.upsert({
      where: { key: def.key },
      update: { name: def.name },
      create: { key: def.key, name: def.name },
    });
    featuresByKey[def.key] = feature;
  }

  return featuresByKey;
}

async function seedPlans(
  featuresByKey: Record<string, Feature>
): Promise<{ basic: Plan; pro: Plan }> {
  const basic = await prisma.plan.upsert({
    where: { name: 'Basic' },
    update: { priceCents: 0 },
    create: { name: 'Basic', priceCents: 0 },
  });

  const pro = await prisma.plan.upsert({
    where: { name: 'Pro' },
    update: { priceCents: 2900 },
    create: { name: 'Pro', priceCents: 2900 },
  });

  // Every plan x feature pair gets an explicit PlanFeature row so the Super Admin toggle UI always has a row to update.
  const planMatrix: Array<{ plan: Plan; enabledKeys: string[] }> = [
    { plan: basic, enabledKeys: ['projects', 'tasks'] },
    { plan: pro, enabledKeys: ['projects', 'tasks', 'analytics', 'export'] },
  ];

  for (const { plan, enabledKeys } of planMatrix) {
    for (const [key, feature] of Object.entries(featuresByKey)) {
      const enabled = enabledKeys.includes(key);
      await prisma.planFeature.upsert({
        where: {
          planId_featureId: {
            planId: plan.id,
            featureId: feature.id,
          },
        },
        update: { enabled },
        create: {
          planId: plan.id,
          featureId: feature.id,
          enabled,
        },
      });
    }
  }

  return { basic, pro };
}

async function seedTenants(plans: { basic: Plan; pro: Plan }): Promise<{
  acme: Tenant;
  globex: Tenant;
}> {
  const acme = await prisma.tenant.upsert({
    where: { slug: 'acme' },
    update: { name: 'Acme Corp', planId: plans.basic.id, isActive: true },
    create: {
      name: 'Acme Corp',
      slug: 'acme',
      planId: plans.basic.id,
      isActive: true,
    },
  });

  const globex = await prisma.tenant.upsert({
    where: { slug: 'globex' },
    update: { name: 'Globex Inc', planId: plans.pro.id, isActive: true },
    create: {
      name: 'Globex Inc',
      slug: 'globex',
      planId: plans.pro.id,
      isActive: true,
    },
  });

  return { acme, globex };
}

async function seedUsers(tenants: { acme: Tenant; globex: Tenant }): Promise<{
  acmeAdmin: User;
  acmeUser: User;
  globexAdmin: User;
  globexUser: User;
}> {
  const superAdminPassword = requireEnv('SEED_SUPERADMIN_PASSWORD');
  const acmePassword = requireEnv('SEED_ACME_PASSWORD');
  const globexPassword = requireEnv('SEED_GLOBEX_PASSWORD');

  const superAdminHash = await bcrypt.hash(superAdminPassword, BCRYPT_COST);
  const acmeHash = await bcrypt.hash(acmePassword, BCRYPT_COST);
  const globexHash = await bcrypt.hash(globexPassword, BCRYPT_COST);

  // Prisma cannot upsert on a compound unique key (tenantId_email) when tenantId is null
  // because PostgreSQL treats NULLs as distinct. Use findFirst + create/update instead.
  const existingSuperAdmin = await prisma.user.findFirst({
    where: { email: 'superadmin@platform.test', tenantId: null },
  });

  if (existingSuperAdmin) {
    await prisma.user.update({
      where: { id: existingSuperAdmin.id },
      data: {
        passwordHash: superAdminHash,
        name: 'Platform Super Admin',
        role: Role.SUPER_ADMIN,
        isActive: true,
      },
    });
  } else {
    await prisma.user.create({
      data: {
        email: 'superadmin@platform.test',
        tenantId: null,
        passwordHash: superAdminHash,
        name: 'Platform Super Admin',
        role: Role.SUPER_ADMIN,
        isActive: true,
      },
    });
  }

  const acmeAdmin = await prisma.user.upsert({
    where: {
      tenantId_email: { tenantId: tenants.acme.id, email: 'admin@acme.test' },
    },
    update: {
      passwordHash: acmeHash,
      name: 'Acme Admin',
      role: Role.TENANT_ADMIN,
      isActive: true,
    },
    create: {
      tenantId: tenants.acme.id,
      email: 'admin@acme.test',
      passwordHash: acmeHash,
      name: 'Acme Admin',
      role: Role.TENANT_ADMIN,
      isActive: true,
    },
  });

  const acmeUser = await prisma.user.upsert({
    where: {
      tenantId_email: { tenantId: tenants.acme.id, email: 'user@acme.test' },
    },
    update: {
      passwordHash: acmeHash,
      name: 'Acme User',
      role: Role.TENANT_USER,
      isActive: true,
    },
    create: {
      tenantId: tenants.acme.id,
      email: 'user@acme.test',
      passwordHash: acmeHash,
      name: 'Acme User',
      role: Role.TENANT_USER,
      isActive: true,
    },
  });

  const globexAdmin = await prisma.user.upsert({
    where: {
      tenantId_email: { tenantId: tenants.globex.id, email: 'admin@globex.test' },
    },
    update: {
      passwordHash: globexHash,
      name: 'Globex Admin',
      role: Role.TENANT_ADMIN,
      isActive: true,
    },
    create: {
      tenantId: tenants.globex.id,
      email: 'admin@globex.test',
      passwordHash: globexHash,
      name: 'Globex Admin',
      role: Role.TENANT_ADMIN,
      isActive: true,
    },
  });

  const globexUser = await prisma.user.upsert({
    where: {
      tenantId_email: { tenantId: tenants.globex.id, email: 'user@globex.test' },
    },
    update: {
      passwordHash: globexHash,
      name: 'Globex User',
      role: Role.TENANT_USER,
      isActive: true,
    },
    create: {
      tenantId: tenants.globex.id,
      email: 'user@globex.test',
      passwordHash: globexHash,
      name: 'Globex User',
      role: Role.TENANT_USER,
      isActive: true,
    },
  });

  return { acmeAdmin, acmeUser, globexAdmin, globexUser };
}

interface SeedProjectInput {
  tenantId: string;
  name: string;
  description: string;
  createdById: string;
  tasks: Array<{
    title: string;
    status: TaskStatus;
    assigneeId: string | null;
  }>;
}

async function seedSampleData(
  tenants: { acme: Tenant; globex: Tenant },
  users: { acmeAdmin: User; acmeUser: User; globexAdmin: User; globexUser: User }
): Promise<void> {
  // Every createdById and assigneeId belongs strictly to the same tenant as the project/task.
  const projectsToSeed: SeedProjectInput[] = [
    {
      tenantId: tenants.acme.id,
      name: 'Acme Website Redesign',
      description: 'Refresh marketing site and landing pages.',
      createdById: users.acmeAdmin.id,
      tasks: [
        { title: 'Audit current landing page', status: TaskStatus.DONE, assigneeId: users.acmeUser.id },
        { title: 'Build new hero section', status: TaskStatus.IN_PROGRESS, assigneeId: users.acmeUser.id },
        { title: 'QA mobile breakpoints', status: TaskStatus.TODO, assigneeId: null },
      ],
    },
    {
      tenantId: tenants.acme.id,
      name: 'Acme Onboarding Flow',
      description: 'Streamline customer signup checklist.',
      createdById: users.acmeUser.id,
      tasks: [
        { title: 'Draft welcome email copy', status: TaskStatus.DONE, assigneeId: users.acmeAdmin.id },
        { title: 'Add progress indicator', status: TaskStatus.TODO, assigneeId: users.acmeUser.id },
        { title: 'Review analytics events', status: TaskStatus.TODO, assigneeId: null },
      ],
    },
    {
      tenantId: tenants.globex.id,
      name: 'Globex Cloud Migration',
      description: 'Move legacy services to managed Kubernetes.',
      createdById: users.globexAdmin.id,
      tasks: [
        { title: 'Provision staging cluster', status: TaskStatus.DONE, assigneeId: users.globexAdmin.id },
        { title: 'Configure CI/CD pipeline', status: TaskStatus.IN_PROGRESS, assigneeId: users.globexUser.id },
        { title: 'Run load tests', status: TaskStatus.TODO, assigneeId: null },
      ],
    },
    {
      tenantId: tenants.globex.id,
      name: 'Globex Q4 Security Audit',
      description: 'Annual compliance and access control review.',
      createdById: users.globexUser.id,
      tasks: [
        { title: 'Rotate service API keys', status: TaskStatus.DONE, assigneeId: users.globexUser.id },
        { title: 'Verify RBAC policies', status: TaskStatus.IN_PROGRESS, assigneeId: users.globexAdmin.id },
        { title: 'Archive audit logs', status: TaskStatus.TODO, assigneeId: null },
      ],
    },
  ];

  for (const item of projectsToSeed) {
    // Projects have no natural unique key, so look up by (tenantId, name) for idempotency.
    let project = await prisma.project.findFirst({
      where: { tenantId: item.tenantId, name: item.name },
    });

    if (!project) {
      project = await prisma.project.create({
        data: {
          tenantId: item.tenantId,
          name: item.name,
          description: item.description,
          createdById: item.createdById,
        },
      });
    }

    for (const taskDef of item.tasks) {
      const existingTask = await prisma.task.findFirst({
        where: {
          tenantId: item.tenantId,
          projectId: project.id,
          title: taskDef.title,
        },
      });

      if (!existingTask) {
        await prisma.task.create({
          data: {
            tenantId: item.tenantId,
            projectId: project.id,
            title: taskDef.title,
            status: taskDef.status,
            assigneeId: taskDef.assigneeId,
          },
        });
      }
    }
  }
}

async function main(): Promise<void> {
  const features = await seedFeatures();
  const plans = await seedPlans(features);
  const tenants = await seedTenants(plans);
  const users = await seedUsers(tenants);
  await seedSampleData(tenants, users);

  const [featureCount, planCount, planFeatureCount, tenantCount, userCount, projectCount, taskCount] =
    await Promise.all([
      prisma.feature.count(),
      prisma.plan.count(),
      prisma.planFeature.count(),
      prisma.tenant.count(),
      prisma.user.count(),
      prisma.project.count(),
      prisma.task.count(),
    ]);

  console.log('Seed completed successfully:');
  console.log(`- Features:     ${featureCount}`);
  console.log(`- Plans:        ${planCount}`);
  console.log(`- PlanFeatures: ${planFeatureCount}`);
  console.log(`- Tenants:      ${tenantCount}`);
  console.log(`- Users:        ${userCount}`);
  console.log(`- Projects:     ${projectCount}`);
  console.log(`- Tasks:        ${taskCount}`);
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
