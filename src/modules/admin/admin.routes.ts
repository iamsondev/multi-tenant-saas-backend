import { Router } from 'express';
import { Role } from '@prisma/client';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../middleware/requireRole';
import plansRoutes from './plans/plans.routes';
import featuresRoutes from './features/features.routes';
import tenantsRoutes from './tenants/tenants.routes';

const router = Router();

// All /api/admin/* routes are global (non-tenant-scoped) and restricted to SUPER_ADMIN.
router.use(authenticate, requireRole(Role.SUPER_ADMIN));

router.use('/plans', plansRoutes);
router.use('/features', featuresRoutes);
router.use('/tenants', tenantsRoutes);

export default router;
