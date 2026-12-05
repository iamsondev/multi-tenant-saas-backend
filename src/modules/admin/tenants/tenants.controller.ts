import { Request, Response } from 'express';
import { asyncHandler } from '../../../utils/asyncHandler';
import {
  CreateTenantInput,
  ListTenantsQuery,
  UpdateTenantInput,
} from './tenants.schema';
import * as tenantsService from './tenants.service';

export const listTenantsController = asyncHandler(async (req: Request, res: Response) => {
  const result = await tenantsService.listTenants(
    req.query as unknown as ListTenantsQuery
  );
  res.json({
    success: true,
    data: result.items,
    meta: result.meta,
  });
});

export const getTenantController = asyncHandler(async (req: Request, res: Response) => {
  const tenant = await tenantsService.getTenantById(req.params.id as string);
  res.json({ success: true, data: tenant });
});

export const createTenantController = asyncHandler(async (req: Request, res: Response) => {
  const result = await tenantsService.createTenant(req.body as CreateTenantInput);
  res.status(201).json({ success: true, data: result });
});

export const updateTenantController = asyncHandler(async (req: Request, res: Response) => {
  const tenant = await tenantsService.updateTenant(
    req.params.id as string,
    req.body as UpdateTenantInput
  );
  res.json({ success: true, data: tenant });
});
