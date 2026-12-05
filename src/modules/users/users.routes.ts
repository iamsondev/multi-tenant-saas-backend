import { Router } from 'express';
import { Role } from '@prisma/client';
import { authenticate } from '../../middleware/authenticate';
import { resolveTenant } from '../../middleware/resolveTenant';
import { requireRole } from '../../middleware/requireRole';
import { validate } from '../../middleware/validate';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  userIdParamSchema,
} from './users.schema';
import {
  createUserController,
  deleteUserController,
  listUsersController,
  updateUserController,
} from './users.controller';

const router = Router();

router.use(authenticate, resolveTenant, requireRole(Role.TENANT_ADMIN, Role.SUPER_ADMIN));

router.get('/', validate({ query: listUsersQuerySchema }), listUsersController);
router.post('/', validate({ body: createUserSchema }), createUserController);
router.patch(
  '/:id',
  validate({ params: userIdParamSchema, body: updateUserSchema }),
  updateUserController
);
router.delete('/:id', validate({ params: userIdParamSchema }), deleteUserController);

export default router;
