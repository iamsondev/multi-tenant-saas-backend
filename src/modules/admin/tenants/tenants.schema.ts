import { z } from 'zod';

export const tenantIdParamSchema = z.object({
  id: z.string().trim().min(1, 'Tenant id is required'),
});

export const listTenantsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});

const slugRegex = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

export const createTenantSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80, 'Name must be at most 80 characters'),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Slug must be at least 3 characters')
    .max(40, 'Slug must be at most 40 characters')
    .regex(slugRegex, 'Slug must contain only lowercase letters, digits, and hyphens, and cannot start or end with a hyphen'),
  planId: z.string().trim().min(1, 'planId is required'),
  admin: z
    .object({
      name: z.string().trim().min(1, 'Admin name is required').max(80),
      email: z.string().trim().toLowerCase().email('Invalid admin email'),
      password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    })
    .optional(),
});

export const updateTenantSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    planId: z.string().trim().min(1).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined || data.planId !== undefined || data.isActive !== undefined,
    { message: 'At least one field (name, planId, or isActive) must be provided' }
  );

export type ListTenantsQuery = z.infer<typeof listTenantsQuerySchema>;
export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;
