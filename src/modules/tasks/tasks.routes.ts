import { Router } from 'express';
import { Role } from '@prisma/client';
import { authenticate } from '../../middleware/authenticate';
import { resolveTenant } from '../../middleware/resolveTenant';
import { requireRole } from '../../middleware/requireRole';
import { requireFeature } from '../../middleware/requireFeature';
import { validate } from '../../middleware/validate';
import {
  createTaskSchema,
  listTasksQuerySchema,
  taskIdParamSchema,
  updateTaskSchema,
} from './tasks.schema';
import {
  createTaskController,
  deleteTaskController,
  getTaskController,
  listTasksController,
  updateTaskController,
} from './tasks.controller';

const router = Router();

router.use(authenticate, resolveTenant, requireFeature('tasks'));

router.get('/', validate({ query: listTasksQuerySchema }), listTasksController);
router.get('/:id', validate({ params: taskIdParamSchema }), getTaskController);

// Super Admin has no tenant, so write operations are restricted to tenant members.
router.post(
  '/',
  requireRole(Role.TENANT_ADMIN, Role.TENANT_USER),
  validate({ body: createTaskSchema }),
  createTaskController
);

router.patch(
  '/:id',
  requireRole(Role.TENANT_ADMIN, Role.TENANT_USER),
  validate({ params: taskIdParamSchema, body: updateTaskSchema }),
  updateTaskController
);

router.delete(
  '/:id',
  requireRole(Role.TENANT_ADMIN, Role.TENANT_USER),
  validate({ params: taskIdParamSchema }),
  deleteTaskController
);

export default router;
