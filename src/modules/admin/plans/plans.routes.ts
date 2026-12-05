import { Router } from 'express';
import { validate } from '../../../middleware/validate';
import {
  createPlanSchema,
  planIdParamSchema,
  updatePlanFeaturesSchema,
  updatePlanSchema,
} from './plans.schema';
import {
  createPlanController,
  deletePlanController,
  getPlanController,
  listPlansController,
  updatePlanController,
  updatePlanFeaturesController,
} from './plans.controller';

const router = Router();

router.get('/', listPlansController);
router.post('/', validate({ body: createPlanSchema }), createPlanController);
router.get('/:id', validate({ params: planIdParamSchema }), getPlanController);
router.patch(
  '/:id',
  validate({ params: planIdParamSchema, body: updatePlanSchema }),
  updatePlanController
);
router.delete('/:id', validate({ params: planIdParamSchema }), deletePlanController);
router.put(
  '/:id/features',
  validate({ params: planIdParamSchema, body: updatePlanFeaturesSchema }),
  updatePlanFeaturesController
);

export default router;
