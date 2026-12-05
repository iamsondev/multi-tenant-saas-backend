import { Router } from 'express';
import { Role } from '@prisma/client';
import { authenticate } from '../../middleware/authenticate';
import { resolveTenant } from '../../middleware/resolveTenant';
import { requireRole } from '../../middleware/requireRole';
import { requireFeature } from '../../middleware/requireFeature';
import { validate } from '../../middleware/validate';
import {
  createProjectSchema,
  listProjectsQuerySchema,
  projectIdParamSchema,
  updateProjectSchema,
} from './projects.schema';
import {
  createProjectController,
  deleteProjectController,
  exportProjectsCsvController,
  getProjectController,
  getProjectStatsController,
  listProjectsController,
  updateProjectController,
} from './projects.controller';

const router = Router();

router.use(authenticate, resolveTenant);

// Register /stats and /export BEFORE /:id so they are not captured as project IDs.
router.get('/stats', requireFeature('analytics'), getProjectStatsController);
router.get('/export', requireFeature('export'), exportProjectsCsvController);

router.get(
  '/',
  requireFeature('projects'),
  validate({ query: listProjectsQuerySchema }),
  listProjectsController
);

router.get(
  '/:id',
  requireFeature('projects'),
  validate({ params: projectIdParamSchema }),
  getProjectController
);

// Super Admin has no tenant, so write operations are restricted to tenant members.
router.post(
  '/',
  requireRole(Role.TENANT_ADMIN, Role.TENANT_USER),
  requireFeature('projects'),
  validate({ body: createProjectSchema }),
  createProjectController
);

router.patch(
  '/:id',
  requireRole(Role.TENANT_ADMIN, Role.TENANT_USER),
  requireFeature('projects'),
  validate({ params: projectIdParamSchema, body: updateProjectSchema }),
  updateProjectController
);

router.delete(
  '/:id',
  requireRole(Role.TENANT_ADMIN),
  requireFeature('projects'),
  validate({ params: projectIdParamSchema }),
  deleteProjectController
);

export default router;
