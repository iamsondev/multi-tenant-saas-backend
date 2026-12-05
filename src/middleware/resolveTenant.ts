import { NextFunction, Request, Response } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { getTenantDb } from '../utils/tenantDb';

export const resolveTenant = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      throw AppError.unauthorized('Authentication required');
    }

    const headerTenantId = req.header('X-Tenant-ID')?.trim();
    let targetTenantId: string | null = null;

    if (req.user.role === Role.SUPER_ADMIN) {
      if (!headerTenantId) {
        throw AppError.badRequest(
          'X-Tenant-ID header is required for Super Admin on tenant routes',
          'TENANT_REQUIRED'
        );
      }
      targetTenantId = headerTenantId;
    } else {
      // Only SUPER_ADMIN may switch tenants via X-Tenant-ID.
      if (headerTenantId !== undefined && headerTenantId.length > 0) {
        throw AppError.forbidden(
          'Only Super Admin may use X-Tenant-ID header',
          'TENANT_HEADER_FORBIDDEN'
        );
      }
      if (!req.user.tenantId) {
        throw AppError.forbidden('No tenant associated with user', 'TENANT_REQUIRED');
      }
      targetTenantId = req.user.tenantId;
    }

    // Load tenant from DB on every request so deactivation takes effect immediately.
    const tenant = await prisma.tenant.findUnique({
      where: { id: targetTenantId },
      select: { id: true, slug: true, planId: true, isActive: true },
    });

    if (!tenant) {
      throw AppError.notFound('Tenant not found');
    }

    if (!tenant.isActive) {
      throw AppError.forbidden('Tenant account is inactive', 'TENANT_INACTIVE');
    }

    req.tenantId = tenant.id;
    req.tenant = tenant;
    req.db = getTenantDb(tenant.id);

    next();
  }
);
