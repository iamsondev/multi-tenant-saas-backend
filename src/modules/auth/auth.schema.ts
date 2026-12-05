import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(1, 'Password is required').max(128, 'Password is too long'),
  tenantSlug: z.string().trim().toLowerCase().min(1).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
