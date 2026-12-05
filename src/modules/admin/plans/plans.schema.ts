import { z } from 'zod';

export const planIdParamSchema = z.object({
  id: z.string().trim().min(1, 'Plan id is required'),
});

const planFeatureInputSchema = z.object({
  featureKey: z.string().trim().min(1, 'featureKey is required'),
  enabled: z.boolean(),
});

export const createPlanSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60, 'Name must be at most 60 characters'),
  priceCents: z.number().int('priceCents must be an integer').min(0, 'priceCents must be >= 0'),
  features: z.array(planFeatureInputSchema).optional(),
});

export const updatePlanSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    priceCents: z.number().int().min(0).optional(),
  })
  .refine((data) => data.name !== undefined || data.priceCents !== undefined, {
    message: 'At least one field (name or priceCents) must be provided',
  });

export const updatePlanFeaturesSchema = z
  .array(planFeatureInputSchema)
  .min(1, 'At least one feature toggle is required');

export type CreatePlanInput = z.infer<typeof createPlanSchema>;
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;
export type UpdatePlanFeaturesInput = z.infer<typeof updatePlanFeaturesSchema>;
