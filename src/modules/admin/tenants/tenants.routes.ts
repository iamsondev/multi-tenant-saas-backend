import { Router } from 'express';
import { validate } from '../../../middleware/validate';
import {
  createTenantSchema,
  listTenantsQuerySchema,
  tenantIdParamSchema,
  updateTenantSchema,
} from './tenants.schema';
import {
  createTenantController,
  getTenantController,
  listTenantsController,
  updateTenantController,
} from './tenants.controller';

const router = Router();

router.get('/', validate({ query: listTenantsQuerySchema }), listTenantsController);
router.post('/', validate({ body: createTenantSchema }), createTenantController);
router.get('/:id', validate({ params: tenantIdParamSchema }), getTenantController);
router.patch(
  '/:id',
  validate({ params: tenantIdParamSchema, body: updateTenantSchema }),
  updateTenantController
);

export default router;
