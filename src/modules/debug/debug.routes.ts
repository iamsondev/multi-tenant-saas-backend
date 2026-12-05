// TEMPORARY DEBUG ROUTER — DELETE IN STEP 7
import { Router, Request, Response } from 'express';
import { Role } from '@prisma/client';
import { authenticate } from '../../middleware/authenticate';
import { resolveTenant } from '../../middleware/resolveTenant';
import { requireRole } from '../../middleware/requireRole';
import { requireFeature } from '../../middleware/requireFeature';
import { asyncHandler } from '../../utils/asyncHandler';
import { AppError } from '../../utils/AppError';
import { getEnabledFeatureKeys } from '../../utils/featureCache';

const router = Router();

router.use(authenticate, resolveTenant);

router.get(
  '/context',
  asyncHandler(async (req: Request, res: Response) => {
    const enabledKeys = await getEnabledFeatureKeys(req.tenant!.planId);
    res.json({
      success: true,
      data: {
        user: req.user,
        tenant: req.tenant,
        tenantId: req.tenantId,
        features: Array.from(enabledKeys),
      },
    });
  })
);

router.get(
  '/projects',
  requireFeature('projects'),
  asyncHandler(async (req: Request, res: Response) => {
    const projects = await req.db!.project.findMany();
    res.json({
      success: true,
      data: projects,
    });
  })
);

router.get(
  '/analytics',
  requireFeature('analytics'),
  asyncHandler(async (req: Request, res: Response) => {
    res.json({
      success: true,
      data: {
        ok: true,
        tenant: req.tenant!.slug,
      },
    });
  })
);

router.get(
  '/admin-only',
  requireRole(Role.TENANT_ADMIN, Role.SUPER_ADMIN),
  asyncHandler(async (_req: Request, res: Response) => {
    res.json({
      success: true,
      data: { ok: true },
    });
  })
);

router.get(
  '/other-tenant-project/:id',
  requireFeature('projects'),
  asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const project = await req.db!.project.findFirst({ where: { id } });
    if (!project) {
      throw AppError.notFound('Project not found');
    }
    res.json({
      success: true,
      data: project,
    });
  })
);

export default router;
