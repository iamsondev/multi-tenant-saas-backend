import { Request, Response } from 'express';
import { asyncHandler } from '../../../utils/asyncHandler';
import * as featuresService from './features.service';

export const listFeaturesController = asyncHandler(async (_req: Request, res: Response) => {
  const features = await featuresService.listFeatures();
  res.json({ success: true, data: features });
});
