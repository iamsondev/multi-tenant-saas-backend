import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/AppError';
import { signToken } from '../../utils/jwt';
import { getEnabledFeatureKeys } from '../../utils/featureCache';
import { LoginInput } from './auth.schema';

// Constant dummy bcrypt hash used when a user is not found so response timing
// does not reveal whether an email exists.
const DUMMY_BCRYPT_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8p5L0K4x8i4l1qE6Z3n6K1sG8p2s6W';

export async function login(input: LoginInput) {
  const { email, password, tenantSlug } = input;

  let tenant: { id: string; name: string; slug: string; isActive: boolean } | null = null;
  let user: {
    id: string;
    name: string;
    email: string;
    passwordHash: string;
    role: Role;
    tenantId: string | null;
    isActive: boolean;
  } | null = null;

  if (tenantSlug) {
    tenant = await prisma.tenant.findUnique({
      where: { slug: tenantSlug },
      select: { id: true, name: true, slug: true, isActive: true },
    });

    if (tenant) {
      user = await prisma.user.findUnique({
        where: {
          tenantId_email: { tenantId: tenant.id, email },
        },
        select: {
          id: true,
          name: true,
          email: true,
          passwordHash: true,
          role: true,
          tenantId: true,
          isActive: true,
        },
      });
    }
  } else {
    // Only SUPER_ADMIN users have tenantId = null.
    // Use findFirst because Prisma cannot query a compound unique key with null.
    user = await prisma.user.findFirst({
      where: {
        email,
        tenantId: null,
        role: Role.SUPER_ADMIN,
      },
      select: {
        id: true,
        name: true,
        email: true,
        passwordHash: true,
        role: true,
        tenantId: true,
        isActive: true,
      },
    });
  }

  // Always run bcrypt.compare even if user is null to prevent timing-based user enumeration.
  const hashToCompare = user ? user.passwordHash : DUMMY_BCRYPT_HASH;
  const passwordValid = await bcrypt.compare(password, hashToCompare);

  if (!user || !passwordValid) {
    throw AppError.unauthorized('Invalid credentials');
  }

  if (!user.isActive) {
    throw AppError.forbidden('User account is inactive', 'USER_INACTIVE');
  }

  if (tenant && !tenant.isActive) {
    throw AppError.forbidden('Tenant account is inactive', 'TENANT_INACTIVE');
  }

  const token = signToken({
    sub: user.id,
    role: user.role,
    tenantId: user.tenantId,
  });

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    },
    tenant: tenant
      ? {
          id: tenant.id,
          name: tenant.name,
          slug: tenant.slug,
        }
      : null,
  };
}

export async function getMe(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      tenantId: true,
      tenant: {
        select: {
          id: true,
          name: true,
          slug: true,
          isActive: true,
          plan: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    throw AppError.unauthorized('User not found');
  }

  // Super Admin acts inside a tenant later via the X-Tenant-ID header (handled in the next step).
  if (user.role === Role.SUPER_ADMIN || !user.tenant) {
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      tenant: null,
      plan: null,
      features: [] as string[],
    };
  }

  if (!user.tenant.isActive) {
    throw AppError.forbidden('Tenant account is inactive', 'TENANT_INACTIVE');
  }

  const enabledFeatures = await getEnabledFeatureKeys(user.tenant.plan.id);

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
    tenant: {
      id: user.tenant.id,
      name: user.tenant.name,
      slug: user.tenant.slug,
      isActive: user.tenant.isActive,
    },
    plan: {
      id: user.tenant.plan.id,
      name: user.tenant.plan.name,
    },
    features: Array.from(enabledFeatures),
  };
}
