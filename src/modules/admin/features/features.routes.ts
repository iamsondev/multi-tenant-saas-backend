import { Router } from 'express';
import { listFeaturesController } from './features.controller';

const router = Router();

router.get('/', listFeaturesController);

export default router;
