import { Router } from 'express';
import {
  createPricingTierGrant,
  deletePricingTierGrant,
  getPricingTierGrants,
  updatePricingTierGrant,
} from '../controllers/pricingTier.controller';
import { Role } from '../interfaces';
import { authMiddleware } from '../middleware/auth';
import { requireUserRole } from '../middleware/permissionHandler';
import requestValidator from '../middleware/requestValidator';
import {
  createPricingTierGrantSchema,
  updatePricingTierGrantSchema,
} from '../schemas';

const router = Router();

router.use(authMiddleware, requireUserRole([Role.ADMIN]));

router.get('/grants', getPricingTierGrants);
router.post(
  '/grants',
  requestValidator.body(createPricingTierGrantSchema),
  createPricingTierGrant
);
router.patch(
  '/grants/:id',
  requestValidator.body(updatePricingTierGrantSchema),
  updatePricingTierGrant
);
router.delete('/grants/:id', deletePricingTierGrant);

export default router;
