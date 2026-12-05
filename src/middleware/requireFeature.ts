import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { getEnabledFeatureKeys } from '../utils/featureCache';

export function requireFeature(key: string) {
  return asyncHandler(
    async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
      if (!req.tenant) {
        // Programming error: requireFeature was mounted without resolveTenant before it.
        throw new AppError(
          500,
          'INTERNAL_ERROR',
          'requireFeature must be used after resolveTenant middleware'
        );
      }

      const enabledKeys = await getEnabledFeatureKeys(req.tenant.planId);
      if (!enabledKeys.has(key)) {
        throw AppError.forbidden(
          `Feature "${key}" is not enabled for your subscription plan`,
          'FEATURE_DISABLED'
        );
      }

      next();
    }
  );
}
