import { Request, Response } from 'express';
import { asyncHandler } from '../../../utils/asyncHandler';
import {
  CreatePlanInput,
  UpdatePlanFeaturesInput,
  UpdatePlanInput,
} from './plans.schema';
import * as plansService from './plans.service';

export const listPlansController = asyncHandler(async (_req: Request, res: Response) => {
  const plans = await plansService.listPlans();
  res.json({ success: true, data: plans });
});

export const getPlanController = asyncHandler(async (req: Request, res: Response) => {
  const plan = await plansService.getPlanById(req.params.id as string);
  res.json({ success: true, data: plan });
});

export const createPlanController = asyncHandler(async (req: Request, res: Response) => {
  const plan = await plansService.createPlan(req.body as CreatePlanInput);
  res.status(201).json({ success: true, data: plan });
});

export const updatePlanController = asyncHandler(async (req: Request, res: Response) => {
  const plan = await plansService.updatePlan(
    req.params.id as string,
    req.body as UpdatePlanInput
  );
  res.json({ success: true, data: plan });
});

export const deletePlanController = asyncHandler(async (req: Request, res: Response) => {
  await plansService.deletePlan(req.params.id as string);
  res.json({ success: true, data: { deleted: true } });
});

export const updatePlanFeaturesController = asyncHandler(async (req: Request, res: Response) => {
  const plan = await plansService.updatePlanFeatures(
    req.params.id as string,
    req.body as UpdatePlanFeaturesInput
  );
  res.json({ success: true, data: plan });
});
