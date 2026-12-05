import { Role } from '@prisma/client';
import { TenantDb } from '../utils/tenantDb';

// Populated by authenticate and resolveTenant middleware in later steps.
export interface RequestUser {
  id: string;
  role: Role;
  tenantId: string | null;
}

export interface RequestTenant {
  id: string;
  slug: string;
  planId: string;
  isActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: RequestUser;
      tenantId?: string | null;
      tenant?: RequestTenant;
      db?: TenantDb;
    }
  }
}
